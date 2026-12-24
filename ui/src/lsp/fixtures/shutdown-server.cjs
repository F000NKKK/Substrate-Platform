// A real stdio child whose final file write happens only after LSP exit.
const { writeFile } = require('node:fs/promises');
let input = Buffer.alloc(0);
process.stdin.on('data', chunk => {
  input = Buffer.concat([input, chunk]);
  while (true) {
    const end = input.indexOf('\r\n\r\n');
    if (end < 0) return;
    const size = Number(/Content-Length:\s*(\d+)/i.exec(input.subarray(0, end).toString())?.[1]);
    if (!Number.isFinite(size) || input.length < end + 4 + size) return;
    const message = JSON.parse(input.subarray(end + 4, end + 4 + size).toString());
    input = input.subarray(end + 4 + size);
    if (message.method === 'exit') {
      writeFile('shutdown-complete', 'done').then(() => process.exit(0), () => process.exit(1));
      return;
    }
    if (message.id !== undefined) {
      const payload = JSON.stringify({ jsonrpc: '2.0', id: message.id, result: message.method === 'initialize' ? { capabilities: {} } : null });
      process.stdout.write(`Content-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`);
    }
  }
});
