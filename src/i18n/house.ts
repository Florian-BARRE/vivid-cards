/* ====== Code Summary ======
 * Strings of the 3D house card and of its editor: the states of doors and
 * windows, the fixed message of each failure (the raw error only goes to the
 * browser console), the labels of the options.
 */

import type { HomeAssistant } from '../core/hass-types';
import { languageOf } from './index';

const en = {
  loading: 'Loading the house…',
  open: 'Open',
  closed: 'Closed',
  reset_view: 'Back to the first view',
  view_label: '3D view of the home; every item is also in the list below',
  error_not_found: 'No house package at this address. Check the address in the card options.',
  error_pilot_not_found:
    'No house package at this address. Check the name of the file in vivid_pilot/houses, and that Vivid Pilot is installed and up to date.',
  error_refused: 'Home Assistant refused to give the house package. Sign in again.',
  error_too_large: 'This house package is too large to be shown.',
  error_fetch: 'Home Assistant did not return the house package.',
  error_viewer: 'The 3D viewer could not be loaded. Reinstall or update Vivid Cards.',
  error_no_webgl: 'This browser cannot show 3D (WebGL is unavailable).',
  error_context_lost: 'The browser closed the 3D view. Reload the page to show it again.',
  error_not_a_zip: 'This file is not a house package (a zip file is expected).',
  error_missing_file: 'This house package is incomplete: a file is missing.',
  error_invalid_manifest: 'The description of this house package cannot be read.',
  error_unsupported_version:
    'This house package was made for another version of the card. Update Vivid Cards or make the package again.',
  error_invalid_model: 'The 3D model of this house package cannot be read.',
  option_package: 'Address of the house package',
  option_package_helper:
    'With Vivid Pilot, readable by signed-in users only: put the zip in vivid_pilot/houses in your configuration folder, then write /api/vivid_pilot/house/its-name.zip. Without it: the www folder and /local/its-name.zip, readable by anyone who knows the address.',
  details: 'Details',
  option_markers: 'Markers on the items of the view',
  option_name: 'Name',
  option_height: 'Height of the view',
  option_ambience: 'Ambience',
  ambience_auto: 'Follows the theme',
  ambience_day: 'Day',
  ambience_evening: 'Evening',
};

type HouseStrings = typeof en;
export type HouseStringKey = keyof HouseStrings;

const fr: HouseStrings = {
  loading: 'Chargement de la maison…',
  open: 'Ouvert',
  closed: 'Fermé',
  reset_view: 'Revenir à la première vue',
  view_label: 'Vue 3D de la maison ; chaque élément est aussi dans la liste dessous',
  error_not_found:
    'Aucun paquet maison à cette adresse. Vérifiez l’adresse dans les options de la carte.',
  error_pilot_not_found:
    'Aucun paquet maison à cette adresse. Vérifiez le nom du fichier dans vivid_pilot/houses, et que Vivid Pilot est installé et à jour.',
  error_refused: 'Home Assistant a refusé de donner le paquet maison. Reconnectez-vous.',
  error_too_large: 'Ce paquet maison est trop volumineux pour être affiché.',
  error_fetch: 'Home Assistant n’a pas renvoyé le paquet maison.',
  error_viewer:
    'La visionneuse 3D n’a pas pu être chargée. Réinstallez ou mettez à jour Vivid Cards.',
  error_no_webgl: 'Ce navigateur ne peut pas afficher la 3D (WebGL indisponible).',
  error_context_lost: 'Le navigateur a fermé la vue 3D. Rechargez la page pour la retrouver.',
  error_not_a_zip: 'Ce fichier n’est pas un paquet maison (un fichier zip est attendu).',
  error_missing_file: 'Ce paquet maison est incomplet : un fichier manque.',
  error_invalid_manifest: 'La description de ce paquet maison est illisible.',
  error_unsupported_version:
    'Ce paquet maison a été fait pour une autre version de la carte. Mettez à jour Vivid Cards ou refaites le paquet.',
  error_invalid_model: 'Le modèle 3D de ce paquet maison est illisible.',
  option_package: 'Adresse du paquet maison',
  option_package_helper:
    'Avec Vivid Pilot, lisible par les seuls utilisateurs connectés : déposez le zip dans vivid_pilot/houses de votre dossier de configuration, puis écrivez /api/vivid_pilot/house/son-nom.zip. Sans lui : le dossier www et /local/son-nom.zip, lisible par quiconque connaît l’adresse.',
  details: 'Détails',
  option_markers: 'Repères sur les éléments de la vue',
  option_name: 'Nom',
  option_height: 'Hauteur de la vue',
  option_ambience: 'Ambiance',
  ambience_auto: 'Suit le thème',
  ambience_day: 'Jour',
  ambience_evening: 'Soir',
};

const LANGUAGES: Record<string, HouseStrings> = { en, fr };

export function houseText(hass: HomeAssistant | undefined, key: HouseStringKey): string {
  return (LANGUAGES[languageOf(hass)] ?? en)[key];
}
