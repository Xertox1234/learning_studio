// Python names and lists: replays five lines of Python and reports which name refers to which list.
// Imported by model.test.mjs and embedded verbatim into the standalone HTML via build.mjs.
//
//   line 0  nums = [1, 2]
//   line 1  other = nums
//   line 2  other.append(3)
//   line 3  backup = nums.copy()  (preset "copy")  or  backup = nums  (preset "alias")
//   line 4  backup.append(4)
//
// `line` is how many lines have run, from 1 to 5: line 3 means the first three lines have run.

const LINE_COUNT = 5;

function listText(items) {
  return "[" + items.join(", ") + "]";
}

function codeFor(index, variant) {
  if (index === 0) return "nums = [1, 2]";
  if (index === 1) return "other = nums";
  if (index === 2) return "other.append(3)";
  if (index === 3) return variant === "alias" ? "backup = nums" : "backup = nums.copy()";
  return "backup.append(4)";
}

export function simModel(params, variant) {
  const v = variant === "alias" ? "alias" : "copy";
  const raw = params && params.line != null ? Number(params.line) : LINE_COUNT;
  const line = Math.max(1, Math.min(LINE_COUNT, Math.round(Number.isFinite(raw) ? raw : LINE_COUNT)));

  // Every list object, in the order Python created it. A name holds the id of the object it refers to.
  const lists = [];
  const names = { nums: null, other: null, backup: null };
  let changedList = null; // the list this line appended to, if any
  let newList = null; // the list this line created, if any
  let boundName = null; // the name this line bound, if any

  for (let i = 0; i < line; i++) {
    changedList = null;
    newList = null;
    boundName = null;
    if (i === 0) {
      lists.push({ id: "list_1", label: "LIST 1", items: [1, 2] });
      names.nums = "list_1";
      newList = "list_1";
      boundName = "nums";
    } else if (i === 1) {
      names.other = names.nums;
      boundName = "other";
    } else if (i === 2) {
      lists.find((l) => l.id === names.other).items.push(3);
      changedList = names.other;
    } else if (i === 3) {
      if (v === "copy") {
        const source = lists.find((l) => l.id === names.nums);
        lists.push({ id: "list_2", label: "LIST 2", items: source.items.slice() });
        names.backup = "list_2";
        newList = "list_2";
      } else {
        names.backup = names.nums;
      }
      boundName = "backup";
    } else {
      lists.find((l) => l.id === names.backup).items.push(4);
      changedList = names.backup;
    }
  }

  const read = (name) => {
    if (!names[name]) return "—";
    return listText(lists.find((l) => l.id === names[name]).items);
  };

  return {
    variant: v,
    line,
    lineNumber: line,
    lineCount: LINE_COUNT,
    code: codeFor(line - 1, v),
    copyLine: codeFor(3, v),
    lists: lists.map((l) => ({ id: l.id, label: l.label, items: l.items.slice() })),
    names: { ...names },
    listCount: lists.length,
    numsText: read("nums"),
    otherText: read("other"),
    backupText: read("backup"),
    numsIsOther: names.nums !== null && names.nums === names.other,
    numsIsBackup: names.nums !== null && names.nums === names.backup,
    changedList,
    newList,
    boundName,
  };
}

export const VARIANTS = {
  copy: { label: "backup = nums.copy()", line: 5 },
  alias: { label: "backup = nums", line: 5 },
};
