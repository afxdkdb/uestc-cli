export const gradeAnalytics = String.raw`
  const scoreKey = (r) => gradeKey(r) + '|' + mark(r);
  let newMarks = new Set(),
    gradeStatus = [];
  async function recordMarks(rows, background = false) {
    const current = owner;
    const marks = rows.filter((r) => mark(r));
    const hashes = await Promise.all(marks.map((r) => digest(scoreKey(r))));
    if (!current || current !== owner) return;
    newMarks = new Set(
      marks.filter((_, i) => prefs.viewedScores && !prefs.viewedScores.includes(hashes[i])).map(scoreKey)
    );
    rememberChanges('成绩', marks.flatMap((r,i) => newMarks.has(scoreKey(r)) ?
      [[r.courseName, '新公布或有更新', termTitle(r.semester), hashes[i]]] : []));
    if (background && prefs.viewedScores) return;
    if (hashes.length) {
      prefs.viewedScores = [...new Set([...hashes, ...(prefs.viewedScores || [])])].slice(0, 1500);
      save();
    }
    gradeStatus = marks;
  }
`;
