import { Share } from 'react-native';
import { getSocietyInfo } from './appInfo';
import { t } from '../i18n';

/** The app's Play Store page until App Settings sends its own link */
const DEFAULT_APP_LINK = 'https://play.google.com/store/apps/details?id=com.gaamtoda.society';

/**
 * Share App (side menu, Profile, My Family): the society's name and the app's download link (App Settings → App
 * Download Link) to any app. Kept apart from services/share.ts, which loads the map module
 */
export const shareApp = () => {
  const society = getSocietyInfo();
  const message = t('Join {society} on our society app to get event, notice and donation updates. Download it here: {link}', {
    society: society.society_name,
    link: society.app_share_link || DEFAULT_APP_LINK,
  });
  return Share.share({ message }).catch(() => {});
};
