import { identity, profile } from './identity';
import { navigation } from './navigation';

export { designReferences, friends } from './directory';
export { navigation } from './navigation';

export const site = {
  ...identity,
  avatar: profile.avatar,
  socials: profile.socials,
  nav: navigation,
};

export const profileAvatar = profile.avatar || (identity.sample ? profile.sampleAvatar : '');
export const usingSampleSocials = identity.sample && profile.socials.length === 0;
export const profileSocials = usingSampleSocials ? profile.sampleSocials : profile.socials;
