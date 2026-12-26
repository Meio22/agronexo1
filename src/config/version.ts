// Sistema de versionamento baseado no package.json
// A versão só muda quando o package.json é atualizado

import packageInfo from '../../package.json';

export const APP_VERSION = `v${packageInfo.version}`;