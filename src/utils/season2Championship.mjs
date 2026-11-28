export const SEASON2 = "season-2-1790801575252";
const seeds = [30, 25, 20, 18, 16, 14, 12, 10, 8, 6, 5, 4, 3, 2, 1, 0];

export function rankCompare(a, b) {
  return b.points - a.points;
}

const total = values => values.reduce((sum, value) => sum + value, 0);
const stats = () => ({ points: 0, wins: 0, top3: 0, top5: 0 });
const isIndependent = team => /^(independent|ind)$/i.test(team || "");

function addScore(entry, result, points) {
  entry.points += points;
  entry.wins += Number(result.isWin === true);
  entry.top3 += Number(result.isTop3 === true);
  entry.top5 += Number(result.isTop5 === true);
}

function entryFor(map, key, field) {
  if (!map.has(key)) map.set(key, { [field]: key, ...stats() });
  return map.get(key);
}

function scoreDrivers(drivers, regularRaces, chaseRaces) {
  const results = new Map();
  for (const race of [...regularRaces, ...chaseRaces]) {
    results.set(race.raceName, new Map(race.attendance.map(row => [String(row.driverId), row])));
  }

  return drivers.map(driver => {
    const rowFor = race => results.get(race.raceName).get(String(driver.id));
    const regularRows = regularRaces.map(rowFor);
    const chaseRows = chaseRaces.map(rowFor);
    const gross = regularRows.map(row => row?.earned ?? 0);
    const penalties = total(regularRows.map(row => row?.penaltyPoints ?? 0));
    const regularGross = total(gross);
    const droppedPoints = total([...gross].sort((a, b) => a - b).slice(0, 3));
    const regularPoints = regularGross - droppedPoints - penalties;
    const chasePoints = total(chaseRows.map(row => row?.totalRacePoints ?? 0));
    const record = stats();

    for (const row of [...regularRows, ...chaseRows]) {
      if (row) addScore(record, row, 0);
    }

    return {
      ...driver,
      ...record,
      dnfs: [...regularRows, ...chaseRows].filter(row => row?.dnf === true).length,
      points: regularPoints,
      regularGross,
      droppedPoints,
      regularPoints,
      chasePoints,
      chaseQualified: false,
      chaseSeed: null,
      chaseSeedPoints: null,
    };
  }).sort(rankCompare);
}

export function championship(drivers, history, tracks) {
  const phases = new Map(tracks.map(track => [track.name, track.phase]));
  const seen = new Set();
  const regularRaces = [];
  const chaseRaces = [];

  for (const race of history) {
    if (race.status !== "Posted" || Number(race.recorderVersion) !== 2 ||
        !Array.isArray(race.attendance) || !Array.isArray(race.results) ||
        seen.has(race.raceName) || phases.get(race.raceName) !== race.phase) continue;
    if (race.phase === "Regular Season") regularRaces.push(race);
    if (race.phase === "Chase") chaseRaces.push(race);
    seen.add(race.raceName);
  }

  const rankedDrivers = scoreDrivers(drivers, regularRaces, chaseRaces);
  const eligible = rankedDrivers.filter(driver =>
    !driver.retired && !driver.isSubstitute && !driver.partTime && !driver.isPartTime && !driver.isGuest
  );
  const regularComplete = regularRaces.length === 12;
  // A tie can affect either Chase qualification or seed points.
  const seedTie = regularComplete && eligible.slice(0, 16).some((driver, index) =>
    eligible[index + 1]?.regularPoints === driver.regularPoints
  );
  const chaseReady = regularComplete && !seedTie;

  if (chaseReady) {
    eligible.slice(0, 16).forEach((driver, index) => {
      driver.chaseQualified = true;
      driver.chaseSeed = index + 1;
      driver.chaseSeedPoints = seeds[index];
      driver.points = driver.chasePoints + seeds[index];
    });
    rankedDrivers.sort((a, b) => Number(b.chaseQualified) - Number(a.chaseQualified) ||
      (a.chaseQualified ? rankCompare(a, b) : b.regularPoints - a.regularPoints));
  }

  const teams = new Map();
  const manufacturers = new Map();

  for (const race of [...regularRaces, ...chaseRaces]) {
    const byManufacturer = new Map();

    for (const row of race.results) {
      if (row.team && !isIndependent(row.team) && Number.isFinite(row.teamPoints)) {
        addScore(entryFor(teams, row.team, "team"), row, row.teamPoints);
      }
      if (row.manufacturer && Number.isFinite(row.totalRacePoints)) {
        if (!byManufacturer.has(row.manufacturer)) byManufacturer.set(row.manufacturer, []);
        byManufacturer.get(row.manufacturer).push(row);
      }
    }

    for (const [manufacturer, rows] of byManufacturer) {
      const standing = entryFor(manufacturers, manufacturer, "manufacturer");
      rows.sort((a, b) => b.totalRacePoints - a.totalRacePoints);
      for (const row of rows.slice(0, 4)) addScore(standing, row, row.totalRacePoints);
    }
  }

  return {
    drivers: rankedDrivers,
    teams: [...teams.values()].sort(rankCompare),
    manufacturers: [...manufacturers.values()].sort(rankCompare),
    regularComplete,
    chaseReady,
    seedTie,
    regularRacesPosted: regularRaces.length,
    chaseRacesPosted: chaseRaces.length,
  };
}
