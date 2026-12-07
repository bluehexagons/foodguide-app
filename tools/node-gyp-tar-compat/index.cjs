const { PassThrough, Readable, Writable } = require('node:stream');
const tar = require('node-tar8');

function extract(options) {
  if (options.file) {
    return tar.extract(options);
  }

  const input = new PassThrough();
  const extraction = tar.extract({ ...options, input: Readable.toWeb(input) });
  const sink = new Writable({
    write(chunk, encoding, callback) {
      input.write(chunk, encoding, callback);
    },
    final(callback) {
      input.end();
      // node-gyp checks the extracted files after its pipeline finishes.
      extraction.then(() => callback(), callback);
    },
    destroy(error, callback) {
      input.destroy();
      callback(error);
    },
  });
  extraction.catch(error => sink.destroy(error));
  return sink;
}

module.exports = { extract };
