export async function boundedText(response, limit = 131072) {
  if (!response.body?.getReader) {
    const text = await response.text();
    if (Buffer.byteLength(text) > limit) throw new Error('Response size limit exceeded.');
    return text;
  }
  const reader = response.body.getReader(),
    chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error('Response size limit exceeded.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((value) => Buffer.from(value))).toString('utf8');
}
export async function providerJson(url, options = {}, fetcher = fetch) {
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    ...options,
  });
  if (!response.ok) throw new Error('Provider request failed.');
  return JSON.parse(await boundedText(response));
}
