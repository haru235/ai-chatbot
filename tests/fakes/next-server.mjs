// Stand-in for next/server: what the API routes use from it, outside Next.js.
export class NextResponse extends Response {
  static json(body, init) {
    return Response.json(body, init);
  }
}

// Work the routes leave for after the response; tests run it with runAfterTasks()
const tasks = [];
export function after(task) {
  tasks.push(task);
}
export async function runAfterTasks() {
  while (tasks.length) await tasks.shift()();
}
export function dropAfterTasks() {
  tasks.length = 0;
}
