import { NextResponse } from "next/server";
import { processHTML } from "@/app/api/htmlToText";
import { fetchWebPage } from "@/app/api/safeFetch";
import { splitIntoPieces, documentsFromNote } from "@/app/api/chunking";
import { isValidHttpUrl } from "@/app/utils";
import { getSignedInUser } from "@/app/api/auth";
import { supabase } from "@/app/api/clients";
import { getEmbedding } from "@/app/api/embedding";
import { takeQuota } from "@/app/api/usage";
import { LIMITS } from "@/app/limits";


// Handle POST requests. Adds a note or a website as a new context, or, with
// contextId, replaces an existing one: new text for a note, a fresh copy of the
// page for a website. Streams { percentage } lines, then { done, contextId }.
export async function POST(req) {
    // Only signed-in users may add context
    const user = await getSignedInUser(req);
    if (!user) {
        return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const encoder = new TextEncoder();
    const send = (controller, data) => controller.enqueue(encoder.encode(JSON.stringify(data) + '\n'));

    const stream = new ReadableStream({
        async start(controller) {
            let created = null; // a context this request made, removed again if saving fails
            try {
                const { text, isUrl, contextId } = await req.json();
                // Who is adding comes from the verified token, not the request body
                const userId = user.uid;

                // Check sizes and the daily limit before any OpenAI cost
                if (typeof text === 'string' && !isUrl && text.length > LIMITS.noteChars) {
                    throw new Error(`Notes can be up to ${LIMITS.noteChars.toLocaleString("en-US")} characters. Try splitting it into smaller notes.`);
                }
                if (!(await takeQuota(userId, "addition", LIMITS.additionsPerDay))) {
                    throw new Error(`You've reached today's limit of ${LIMITS.additionsPerDay} additions and edits. It resets at midnight UTC.`);
                }

                // Find or create the context this request saves into
                const context = contextId
                    ? await getOwnContext(contextId, userId)
                    : await newContext({ text, isUrl, userId });
                if (context.created) created = context;

                // A website is always re-read from its address; a note uses the new text
                const input = context.kind === 'url' ? context.source : (text || '').trim();
                if (!input) throw new Error("Please enter some text.");

                // Turn the input into searchable pieces before touching anything saved
                const documents = [];
                const generate = context.kind === 'url'
                    ? generateDocumentsFromUrl(input)
                    : generateDocumentsFromText(input, user.name);
                for await (const document of generate) documents.push(document);
                if (documents.length === 0) throw new Error("No readable text was found.");
                if (documents.length > LIMITS.piecesPerContext) {
                    throw new Error(`That's too long to add: it would make ${documents.length} pieces, and the limit is ${LIMITS.piecesPerContext}. Try a shorter note or a more specific page.`);
                }

                // Replace the context's old pieces with the new ones
                await clearContextDocuments(context.id);
                await updateContext(context, input);
                let done = 0;
                for (const document of documents) {
                    await processDocument(document, userId, context.id);
                    done++;
                    send(controller, { percentage: Math.round(done / documents.length * 100) });
                }
                created = null; // saved: keep it
                console.log(`Saved ${done} pieces for context ${context.id}`);
                send(controller, { percentage: 100, done: true, contextId: context.id });
            } catch (error) {
                // Handle errors by sending an error message
                console.error("Error in POST request:", error);
                // A context made by this request but never filled would show up empty
                if (created) {
                    const { error: cleanupError } = await supabase.from("contexts").delete().eq("id", created.id);
                    if (cleanupError) console.error("Couldn't remove the unfinished context:", cleanupError);
                }
                send(controller, { error: error.message });
            } finally {
                // Close the stream
                controller.close();
            }
        }
    });

    // Return a server-sent event (SSE) response
    return new NextResponse(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
        },
    });
}

// The user's own context with this id, or an error if it isn't theirs.
async function getOwnContext(id, userId) {
    const { data, error } = await supabase
        .from("contexts")
        .select("id, kind, source")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("That context no longer exists.");
    return data;
}

// Creates a context for new input. Adding a website the user already added
// refreshes that one instead of making a second copy.
async function newContext({ text, isUrl, userId }) {
    const input = (text || '').trim();
    if (!input) throw new Error("Either text or URL must be provided");

    if (isUrl) {
        if (!isValidHttpUrl(input)) throw new Error("Invalid URL provided");
        const { data: existing, error } = await supabase
            .from("contexts")
            .select("id, kind, source")
            .eq("user_id", userId)
            .eq("kind", "url")
            .eq("source", input)
            .maybeSingle();
        if (error) throw error;
        if (existing) return existing;
    }

    const { data, error } = await supabase
        .from("contexts")
        .insert(isUrl
            ? { user_id: userId, kind: "url", source: input }
            : { user_id: userId, kind: "text", title: noteTitle(input), content: input })
        .select("id, kind, source")
        .single();
    if (error) throw error;
    return { ...data, created: true };
}

// Saves the latest text of a note, and marks the context as updated.
async function updateContext(context, input) {
    const changes = { updated_at: new Date().toISOString() };
    if (context.kind === 'text') Object.assign(changes, { title: noteTitle(input), content: input });
    const { error } = await supabase.from("contexts").update(changes).eq("id", context.id);
    if (error) throw error;
}

// The first line of a note, shortened, as its title in the list.
function noteTitle(text) {
    const first = text.split('\n').map((l) => l.trim()).find(Boolean) || "Note";
    return first.length > 80 ? first.slice(0, 77) + "..." : first;
}

// Deletes the searchable pieces saved for a context.
async function clearContextDocuments(contextId) {
    const { error } = await supabase.from("documents").delete().eq("context_id", contextId);
    if (error) throw error;
}

// Process and embed a single document
async function processDocument(document, userId, contextId) {
    try {
        // Get the text embedding from OpenAI
        const embedding = await getEmbedding(document.content);
        // Insert the document along with its embedding into the Supabase database
        await insertDocument(document.content, embedding, { source: document.metadata.source, by: userId }, contextId);
    } catch (error) {
        console.error("Error processing document:", error);
    }
}

// Insert a document with its embedding and metadata into the Supabase database
async function insertDocument(content, embedding, metadata, contextId) {
    if (content.split(" ").length < 2) return;
    const { error } = await supabase
        .from("documents")
        .insert({ content, embedding, metadata, context_id: contextId });

    if (error) throw error;
}


// Generate documents from a URL by splitting and organizing content
export async function* generateDocumentsFromUrl(url) {
    const html = await fetchWebPage(url); // size, time and private-address limits: see safeFetch.js
    const processedContent = processHTML(html);

    let currentDocument = '';
    let headingStack = [];
    let isNewSection = true;

    for (const { tag, text } of processedContent) {
        if (tag === 'title') {
            // Set the title as the initial heading
            headingStack = [text];
        } else if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {

            // Yield the current document if it has content. A short leftover
            // like "2024 — Now" usually belongs to the heading that follows,
            // so it's carried into the next section instead.
            const carried = currentDocument.trim().length < 40 ? currentDocument.trim() : '';
            if (currentDocument.trim() && !carried) {
                for (const doc of splitIntoPieces(currentDocument.trim())) {
                    yield {
                        content: headingStack.join(" > ") + " => " + doc,
                        metadata: { source: url },
                    };
                }
                currentDocument = '';
            }
            // Mark as a new section
            isNewSection = true;
            // Update the heading stack based on the heading level
            headingStack = headingStack.slice(0, parseInt(tag.charAt(1))).concat(text);
        }

        // Add text to the current document
        // (one piece per line, so labels and values from separate blocks don't run together)
        currentDocument += isNewSection ? '' : `\n${text}`;
        isNewSection = false;
    }

    // Yield any remaining content as a final document
    if (currentDocument.trim()) {
        for (const doc of splitIntoPieces(currentDocument.trim())) {
            yield {
                content: headingStack.join(" > ") + " => " + doc,
                metadata: { source: url },
            };
        }
    }
}

// The searchable pieces of a typed note (see app/api/chunking.js)
export async function* generateDocumentsFromText(text, userName) {
    yield* documentsFromNote(text, userName);
}
