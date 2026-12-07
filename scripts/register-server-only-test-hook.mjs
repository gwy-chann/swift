import { register } from 'node:module';

// Allows Node's built-in test runner to import server-only modules without
// switching React itself into the react-server export condition (which omits
// client hooks like useSyncExternalStore used by store unit tests).
// Next.js builds NEVER load this hook and always enforce the real server-only guard.
register(
  'data:text/javascript,' +
    encodeURIComponent(`
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') {
    return { shortCircuit: true, url: 'data:text/javascript,export default {};' };
  }
  return nextResolve(specifier, context);
}
`)
);
