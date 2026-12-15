export interface CommentableLines {
  RIGHT: Set<number>;
  LEFT: Set<number>;
}

export function commentableLinesForPatch(patch: string | undefined): CommentableLines {
  const RIGHT = new Set<number>();
  const LEFT = new Set<number>();
  if (!patch) return { RIGHT, LEFT };

  let oldLine = 0;
  let newLine = 0;
  for (const row of patch.split("\n")) {
    const hunk = row.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      oldLine = parseInt(hunk[1], 10);
      newLine = parseInt(hunk[2], 10);
      continue;
    }

    const marker = row[0];
    if (marker === "+") {
      RIGHT.add(newLine++);
    } else if (marker === "-") {
      LEFT.add(oldLine++);
    } else if (marker === " ") {
      RIGHT.add(newLine++);
      LEFT.add(oldLine++);
    }
  }

  return { RIGHT, LEFT };
}
