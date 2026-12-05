// Versions declared by devenv's versions.json. This is a read-only fallback:
// it lets the UI show what devenv supports when the signed catalog is offline,
// but these entries have no published artifacts or signature, so installs stay
// disabled until a signed manifest is available.
function declared(packageName: string, version: string): LairToolVersion {
  return {
    package: packageName,
    version,
    build: 0,
    url: "",
    sha256: "",
    size: 0,
    published: "",
    prerelease: false,
    lts: false,
    catalogOnly: true,
  };
}

export const DECLARED_TOOL_VERSIONS: LairToolVersion[] = [
  ...["8.4", "8.3"].map((version) => declared("php", version)),
  ...["26", "24", "22"].map((version) => declared("node", version)),
  ...["2"].map((version) => declared("composer", version)),
  ...["2"].map((version) => declared("caddy", version)),
];

/**
 * Adds declared versions that the signed catalog does not publish yet.
 * A declared line is considered covered when the catalog has that exact
 * version or a patch release in the same line (e.g. "24" vs "24.23.0").
 */
export function withDeclaredVersions(
  signed: LairToolVersion[],
  packageName: string,
): LairToolVersion[] {
  const result = [...signed];
  for (const item of DECLARED_TOOL_VERSIONS) {
    if (item.package !== packageName) continue;
    const covered = result.some(
      (version) => version.version === item.version || version.version.startsWith(`${item.version}.`),
    );
    if (!covered) result.push(item);
  }
  return result;
}
