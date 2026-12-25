// Small helpers shared by the tests.

// A request to an API route, signed in as `uid` unless it's null
export function apiRequest(path, { body, uid = "u1", method = "POST" } = {}) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json", ...(uid ? { authorization: `Bearer test-${uid}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// The objects of a streamed (one JSON object per line) response
export async function readLines(response) {
  const text = await response.text();
  return text.split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

// A one-page PDF with these lines of text, or with none (like a scan)
export function makePdf(lines = []) {
  const stream = lines.length
    ? "BT /F1 12 Tf 72 720 Td " + lines.map((line, i) => (i ? "0 -18 Td " : "") + `(${line}) Tj`).join(" ") + " ET"
    : "";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((object, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
    + offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")
    + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}
