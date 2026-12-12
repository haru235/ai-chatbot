import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import { getSignedInUser } from "@/app/api/auth";
import { EMBEDDING_MODEL, MATCH_THRESHOLD } from "@/app/api/embedding";

// Initialize OpenAI client with API key from environment variables
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Initialize Supabase client with URL and service role key from environment variables
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// POST request handler function
export async function POST(req) {
  // Only signed-in users may chat
  const user = await getSignedInUser(req);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  // Encoder to encode response data
  const encoder = new TextEncoder();

  // Create a readable stream to handle the response
  const stream = new ReadableStream({
    async start(controller) {
      try {
        // Parse JSON body of the request to extract messages and query
        const { messages, query, useOnlyMyContext, language } = await req.json();
        const userId = user.uid; // from the verified token, not the request body
        console.log("Received request:", { messages, query, useOnlyMyContext, userId, language });

        // Call Supabase RPC function to match documents based on the query embedding
        const { data: documents, error } = await supabase.rpc("match_documents", {
          // Search with a standalone version of the question, so follow-ups find the right notes
          query_embedding: await getEmbedding(await buildSearchQuery(messages, query)),
          match_threshold: MATCH_THRESHOLD, // How similar a note must be to count
          match_count: 5, // Number of documents to return
          user_id: useOnlyMyContext ? userId : null,
        });

        // Handle errors during document retrieval
        if (error) {
          throw new Error("Failed to retrieve relevant documents");
        }

        console.log(`${documents.length} contexts found!`);

        // Send matched documents as context to the client
        controller.enqueue(encoder.encode(JSON.stringify({ type: 'context', documents }) + '\n'));

        // Combine the contents of all matched documents into a single context string
        const context = documents.map(doc => doc.content).join("\n\n");
        // Create a system prompt incorporating the context for the AI to generate a response
        // With "Only use my context" on, answer strictly from the user's notes;
        // otherwise prefer the notes and fall back to general knowledge.
        const answerRule = useOnlyMyContext
          ? "Answer only from the context above, which comes from the user's own notes. Do not use outside or general knowledge. If the context is empty or does not answer the question, say that the user's notes don't cover it and suggest adding context about it."
          : "Answer based on the context above. If it is empty or does not cover the question, answer with general knowledge.";
        const systemPrompt = `Context: ${context || "(none)"}\n${answerRule} Always respond in ${language}. Translate your response to ${language}, regardless of the input language.`;

        // Generate a streaming completion using OpenAI's API
        const completionStream = await openai.chat.completions.create({
          messages: [{ role: "system", content: systemPrompt }, ...messages, {role: 'user',content:`Respond in ${language}`}],
          model: "gpt-4o-mini", // Specify the model to use for the completion
          stream: true, // Enable streaming for the response
        });

        // Stream the response content back to the client as it is generated
        for await (const chunk of completionStream) {
          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            controller.enqueue(encoder.encode(JSON.stringify({ type: 'content', content }) + '\n'));
          }
        }
      } catch (error) {
        // Handle errors in the POST request and log them
        console.error('Error in POST request:', error);
        controller.enqueue(encoder.encode(JSON.stringify({ error: error.message }) + '\n'));
      } finally {
        // Close the stream once the process is complete
        controller.close();
      }
    },
  });

  // Return the stream as the response with appropriate headers for server-sent events
  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}

// Turns the latest message into a standalone search query using the recent
// conversation, so a follow-up like "how much does it cost?" searches for what
// "it" refers to. The first message of a chat is searched as typed.
async function buildSearchQuery(messages, query) {
  const recent = (messages || [])
    .slice(0, -1) // the last message is the query itself
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-4)
    .filter((m) => m.content && m.content !== "Ask me anything!");
  if (!recent.some((m) => m.role === "user")) return query;

  try {
    const transcript = recent
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 500)}`)
      .join("\n");
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      max_tokens: 80,
      messages: [
        {
          role: "system",
          content:
            "Rewrite the user's latest message as a standalone search query, using the conversation only to resolve what it refers to. Keep it in the user's language. If it is already standalone or starts a new topic, return it unchanged. Reply with the query only.",
        },
        { role: "user", content: `Conversation:\n${transcript}\n\nLatest message: ${query}` },
      ],
    });
    return completion.choices[0]?.message?.content?.trim() || query;
  } catch (error) {
    console.error("Error rewriting search query, using it as typed:", error);
    return query;
  }
}

// Helper function to get the embedding of a text using OpenAI's API
async function getEmbedding(text) {
  try {
    // Request the embedding from OpenAI
    const response = await openai.embeddings.create({
      model: EMBEDDING_MODEL, // Must match the model used when saving context
      input: text, // Input text to be embedded
    });

    // Check for a valid embedding response
    if (!response.data?.[0]?.embedding) {
      throw new Error('Invalid embedding response');
    }

    // Return the embedding vector
    return response.data[0].embedding;
  } catch (error) {
    // Handle and log errors in the embedding process
    console.error('Error getting embedding:', error);
    throw error;
  }
}