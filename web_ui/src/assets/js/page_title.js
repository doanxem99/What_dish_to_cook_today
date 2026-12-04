import { t } from '../../i18n'

//One place builds the product title suffix: the router uses it per route, dish detail after load.
export function setPageTitle(name) {
  document.title = name ? `${name} · ${t('common.appName')}` : t('common.appName')
}
