-- One-time repair (2026-12-27): the owner's Fern win was never recorded
-- (member_wins 0, no reward cooldown flag, coins still Milo's 5), so the
-- pack + 15 coins never landed and Skyler stayed locked. Credit the win
-- and reward exactly once. The WHERE signature makes this a no-op for
-- every other save, for a save that has since recorded a Fern win, and
-- on any re-run (migrations run once; the flag is belt-and-suspenders).
UPDATE saves SET
  member_wins = member_wins + 1,
  total_wins = total_wins + 1,
  currency = currency + 15,
  unopened_packs = unopened_packs + 1,
  flags_json = json_set(
    flags_json,
    '$.fernRewardRepairV1', 1,
    '$.rewardMemberUntil', CAST(strftime('%s', 'now') AS INTEGER) * 1000 + 86400000
  ),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE owner_key = 'owner'
  AND member_wins = 0
  AND total_wins >= 1
  AND json_extract(flags_json, '$.fernRewardRepairV1') IS NULL
  AND json_extract(flags_json, '$.rewardMemberUntil') IS NULL;
