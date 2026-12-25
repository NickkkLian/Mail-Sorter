(() => {
  const transport = window.fetch;
  const fileRequest = /^https:\/\/api\.github\.com\/repos\/[^/?#]+\/[^/?#]+\/(contents(?:[/?#]|$)|git\/blobs\/)/;

  window.fetch = async function(url, init) {
    if (!fileRequest.test(url)) return transport.call(this, url, init);
    const stop = new AbortController();
    const signal = init?.signal ? AbortSignal.any([init.signal, stop.signal]) : stop.signal;
    let timer;
    try {
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new TypeError('network timeout'));
          stop.abort();
        }, 120000);
      });
      // Keep the deadline active while the caller's response body is arriving.
      const answer = (async () => {
        const response = await transport.call(this, url, {...init, signal});
        if (!response.body) return response;
        return new Response(await response.arrayBuffer(), {
          status:response.status, statusText:response.statusText, headers:response.headers,
        });
      })();
      return await Promise.race([answer, deadline]);
    } finally {
      clearTimeout(timer);
    }
  };
})();
