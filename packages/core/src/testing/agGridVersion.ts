import { AllCommunityModule } from 'ag-grid-community';

/**
 * True when the installed `ag-grid-community` is at least `major.minor`.
 * Use it to skip a spec of behaviour that a newer Community minor adds, so the
 * conformance matrix (tools/conformance/matrix.mjs) can still run the spec file
 * against the older minors in the peer range.
 */
export function agGridAtLeast(version: `${number}.${number}`): boolean {
  const [major = 0, minor = 0] = version.split('.').map(Number);
  const [installedMajor = 0, installedMinor = 0] = AllCommunityModule.version.split('.').map(Number);
  return installedMajor > major || (installedMajor === major && installedMinor >= minor);
}
