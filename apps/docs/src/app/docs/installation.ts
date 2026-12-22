import { LIBREGRID_VERSION } from '../../version';

// The release workflow stamps the site with the lockstep version.
const candidate = LIBREGRID_VERSION.includes('-rc.');
const target = candidate ? LIBREGRID_VERSION : '2';
export const INSTALL_NOTICE = candidate
  ? 'Release candidate. Use these exact versions for testing.'
  : LIBREGRID_VERSION.startsWith('1.')
    ? 'Release preview. Install these versions once LibreGrid 2 is published.'
    : '';
export const ANGULAR_INSTALL = `npm install ag-grid-community@37.0.0 ag-grid-angular@37.0.0 @libregrid/angular@${target} @libregrid/row-grouping@${target}`;
