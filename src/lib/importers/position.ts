export function parsePositionToken(token: string): {
  position: string;
  positionRank: number | null;
} {
  const match = /^([A-Z]+)(\d+)?$/.exec(token.trim());
  if (!match) {
    return { position: token.trim(), positionRank: null };
  }
  const [, position, positionRankStr] = match;
  return {
    position,
    positionRank: positionRankStr ? Number(positionRankStr) : null,
  };
}
