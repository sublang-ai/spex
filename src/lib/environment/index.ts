// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// Spec packages and environments (DR-104): the format, requests and
// lock, the registry and Git sources, resolution, the store and
// installs, exports, the placed specs' record and marker, citations across a
// release's boundary (DR-174) and the built-in spec package.

export {
  FormatError, ROOT_FILES, foldPath, isKebabName, isLanguageTag, isPackageName, isSkillName,
  listReleaseFiles, parsePackageName, parseReleaseManifest, parseReleaseManifest as parseManifest,
  portablePathIssues, sha256Hex, skillFrontmatterName, specItemIds,
  type Issue, type ReleaseFile, type ReleaseManifest, type ReleaseManifest as Manifest,
} from "./format.js";
export {
  readReleaseFolder, readReleaseFolder as readRelease, readReleaseManifestSync as readManifest,
  parseManifestText, serializeManifest, type PackageRelease, type PackageRelease as Release,
} from "./release.js";
export { publicationIssues as publishIssues } from "./archive.js";
export { migrateRelease, type MigrationReport } from "./migrate.js";
export {
  compareVersions, isRequirement, isVersion, MAX_REQUIREMENT_BYTES, parseRequirement, parseVersion,
  satisfies, VersionError, type Requirement, type RequirementOp, type Version,
} from "./semver.js";
export * from "./requests.js";
export * from "./lock.js";
export { reformatEmptyEnvironment } from "./reformat.js";
export * from "./registry.js";
export * from "./registries.js";
export * from "./git-source.js";
export * from "./resolve.js";
export * from "./store.js";
export * from "./layout.js";
export {
  ENGINE_LINKS_EXCLUDE, INSTALL_RECORD, InstallError, LockMismatchError,
  compilerHistoryExcludes, install, installedPackages, missingPathSources, prepareEnvironment, recordedPackages,
  type InstallEngine, type InstallOptions, type InstallReport, type PrepareOptions,
} from "./install.js";
export { InstalledTreeBusyError } from "./install-record.js";
export { LinkedSpexDirError } from "./layout.js";
export * from "./placed-record.js";
export * from "./marker.js";
export * from "./exports.js";
export * from "./own-paths.js";
export * from "./agent-folders.js";
export {
  packFiles, packRelease, unpackRelease, setPublicationFields, preparePublication,
  publishRelease, publicationIssues, readPublishableRelease, type PublicationFields, type UnpackedRelease,
} from "./archive.js";
export * from "./tar.js";
export * from "./citations.js";
export {
  builtinLock,
  stagedBuiltinPackage,
  prepareBuiltinEnvironment,
  prepareProjectEnvironment,
  rehomeBuiltinLock,
  builtinRegistrySource,
  compositeRegistry,
  ensureBuiltinRequest,
  seedBuiltinPackage,
  type BuiltinPackage,
  type BuiltinRelease,
  type BuiltinSourceOptions,
} from "./builtins.js";
