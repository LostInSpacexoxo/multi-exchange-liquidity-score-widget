export function info(type) {
  switch (type) {
    case "allPerpMetas":
      return [{ universe: [] }];
    case "spotMeta":
      return {
        tokens: [
          { name: "USDC", index: 0, szDecimals: 6 },
          { name: "UBTC", index: 1, szDecimals: 5 },
        ],
        universe: [{ index: 3, name: "@3", tokens: [1, 0] }],
      };
    case "perpDexs":
      return [null];
    default:
      throw Error("Unexpected metadata request");
  }
}
export function intercept(t, handle) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const { headers, body, method } = init;
    const request = {
      url: new URL(url),
      headers: new Headers(headers),
      body: body || "",
      method,
    };
    calls.push(request);
    const data = handle(request);
    return Response.json(data);
  });
  return calls;
}
