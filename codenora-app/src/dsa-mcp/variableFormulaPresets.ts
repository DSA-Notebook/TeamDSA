/**
 * DSA Notebook — Shared dynamic formula presets for variable inputs.
 *
 * Inspects the active DsaNotebookState to generate clickable, ready-to-apply
 * formulas (e.g., `sum(nums)`, `max(nums)`, `nums[i]`, `j - i + 1`) tailored
 * to the structures and pointers currently on the canvas.
 */

import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";

export interface VariableFormulaPreset {
  id: string;
  label: string;
  expression: string;
  /** Suggested variable name when creating a new variable from this preset. */
  suggestedName: string;
  /** If true, inserts as an editable template instead of committing immediately. */
  isTemplate?: boolean;
}

export function buildVariableFormulaPresets(
  dsaState: DsaNotebookState | null,
): VariableFormulaPreset[] {
  const structures = Object.values(dsaState?.structures ?? {});
  const seqStruct =
    structures.find(
      (s) =>
        s.kind === "array" ||
        s.kind === "linked_list" ||
        s.kind === "stack" ||
        s.kind === "queue",
    ) ?? structures[0];

  const seqRef = seqStruct
    ? /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(seqStruct.label || "")
      ? seqStruct.label
      : seqStruct.id
    : null;

  const pointers = Object.values(dsaState?.pointers ?? {}).filter(
    (p) => p.targetKind === "structure" && p.targetIndex !== null,
  );
  const presets: VariableFormulaPreset[] = [];

  if (seqRef && seqStruct && (seqStruct.kind === "array" || seqStruct.kind === "linked_list" || seqStruct.kind === "stack" || seqStruct.kind === "queue")) {
    presets.push(
      {
        id: "sum",
        label: `sum(${seqRef})`,
        expression: `sum(${seqRef})`,
        suggestedName: "total",
      },
      {
        id: "max",
        label: `max(${seqRef})`,
        expression: `max(${seqRef})`,
        suggestedName: "maxVal",
      },
      {
        id: "min",
        label: `min(${seqRef})`,
        expression: `min(${seqRef})`,
        suggestedName: "minVal",
      },
      {
        id: "avg",
        label: `avg(${seqRef})`,
        expression: `avg(${seqRef})`,
        suggestedName: "mean",
      },
      {
        id: "len",
        label: `len(${seqRef})`,
        expression: `len(${seqRef})`,
        suggestedName: "n",
      },
      {
        id: "isSorted",
        label: `isSorted(${seqRef})`,
        expression: `isSorted(${seqRef})`,
        suggestedName: "sorted",
      },
    );

    const onSeqPointers = pointers.filter(
      (p) => p.targetStructureId === seqStruct.id,
    );
    if (onSeqPointers.length >= 1) {
      const p1 = onSeqPointers[0].name;
      presets.push({
        id: "index_p1",
        label: `${seqRef}[${p1}]`,
        expression: `${seqRef}[${p1}]`,
        suggestedName: "curr",
      });
    }
    if (onSeqPointers.length >= 2) {
      const p1 = onSeqPointers[0].name;
      const p2 = onSeqPointers[1].name;
      presets.push(
        {
          id: "slice_sum",
          label: `sum(${seqRef}, ${p1}, ${p2})`,
          expression: `sum(${seqRef}, ${p1}, ${p2})`,
          suggestedName: "winSum",
        },
        {
          id: "span",
          label: `${p2} - ${p1} + 1`,
          expression: `${p2} - ${p1} + 1`,
          suggestedName: "winLen",
        },
      );
    }
  } else if (seqRef) {
    presets.push({
      id: "len",
      label: `len(${seqRef})`,
      expression: `len(${seqRef})`,
      suggestedName: "size",
    });
  }

  presets.push(
    {
      id: "tpl_abs",
      label: "abs(…)",
      expression: "abs()",
      suggestedName: "diff",
      isTemplate: true,
    },
    {
      id: "tpl_floor",
      label: "floor(…)",
      expression: "floor()",
      suggestedName: "mid",
      isTemplate: true,
    },
    {
      id: "tpl_max2",
      label: "max(a, b)",
      expression: "max(a, b)",
      suggestedName: "best",
      isTemplate: true,
    },
    {
      id: "tpl_min2",
      label: "min(a, b)",
      expression: "min(a, b)",
      suggestedName: "lowest",
      isTemplate: true,
    },
  );

  return presets;
}
