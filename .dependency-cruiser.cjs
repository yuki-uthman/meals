// The layer rules, as a check. Until now they were a convention: nothing stopped
// `domain/` from importing `ui/`. Type-only imports count, because a type that
// crosses a layer couples the layers as much as a value does.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-imports-only-domain',
      comment:
        'The domain is pure: it imports nothing outside src/domain, and no package. ' +
        'That is what makes every rule testable without a browser or a database.',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { pathNot: '^src/domain/' },
    },
    {
      name: 'ports-import-only-domain',
      comment:
        'A port is stated in domain terms. It may import the domain and another port, ' +
        'and nothing that knows a screen, an adapter or an SDK.',
      severity: 'error',
      from: { path: '^src/ports/' },
      to: { pathNot: '^src/(domain|ports)/' },
    },
    {
      name: 'ui-never-imports-adapters',
      comment: 'A screen reaches the store through a port, never through the adapter.',
      severity: 'error',
      from: { path: '^src/ui/' },
      to: { path: '^src/adapters/' },
    },
    {
      name: 'only-adapters-import-the-sdk',
      comment: 'Only src/adapters/supabase knows Supabase.',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/adapters/supabase/' },
      to: { path: '@supabase/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
