export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'sdk' || specifier.startsWith('sdk/')) {
    return { shortCircuit: true, url: new URL('./mock-sdk.js', import.meta.url).href };
  }
  return nextResolve(specifier, context);
}
