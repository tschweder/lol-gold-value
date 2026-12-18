// Icon file names (apps/web/public/img/<dir>/<file>) and where scripts/fetch-icons.ts downloads them from.
// Data Dragon has the base Smite icon only; it has no monster images and no Unleashed / Primal Smite icons, so those
// come from the same 16.23 game build on CommunityDragon:
//   - Primal Smite: summoner-spells.json lists three "Primal Smite" entries with iconPath DATA/Spells/Icons2D/110x_Smite.png
//     (1101 Scorchclaw Pup, 1102 Gustwalker Hatchling, 1103 Mosstomper Seedling in Data Dragon item.json);
//   - Unleashed Smite: game/data/spells/icons2d/avatarsmite_firstupgrade.png (pixel-identical to the wiki's
//     "File:Unleashed Smite.png", checked 2026-12-05);
//   - monsters: the 16.23 minimap icons (game/assets/ux/minimap/icons/).
const CD = 'https://raw.communitydragon.org/16.23';
export const DDRAGON_VERSION = '16.23.1';

export const SUMMONER_ICONS: Record<string, string> = {
  'SummonerSmite.png': `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/spell/SummonerSmite.png`,
  'UnleashedSmite.png': `${CD}/game/data/spells/icons2d/avatarsmite_firstupgrade.png`,
  'PrimalSmiteScorchclaw.png': `${CD}/game/data/spells/icons2d/1101_smite.png`,
  'PrimalSmiteGustwalker.png': `${CD}/game/data/spells/icons2d/1102_smite.png`,
  'PrimalSmiteMosstomper.png': `${CD}/game/data/spells/icons2d/1103_smite.png`,
};

export const MONSTER_ICONS: Record<string, string> = Object.fromEntries(
  ['baron', 'dragon_cloud', 'dragon_chemtech', 'dragon_mountain', 'dragon_infernal', 'dragon_hextech', 'dragon_ocean',
    'dragon_elder', 'riftherald', 'grub'].map((n) => [`${n}.png`, `${CD}/game/assets/ux/minimap/icons/${n}.png`]),
);
