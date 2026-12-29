import React from "react";

import type {
  CallStackStructure,
  HashMapStructure,
} from "../../../../server/dsa/dsaStateModel";
import { parsePrimitiveInput } from "../DsaComponentPalette";
import { compactInputStyle, Divider, toolbarBtnStyle } from "./styles";
import type { RunActionFn } from "./types";

export interface RuntimeStructureSectionsProps {
  selectedHashMap: HashMapStructure | null;
  selectedCallStack: CallStackStructure | null;
  hmKeyDraft: string;
  setHmKeyDraft: (val: string) => void;
  hmValDraft: string;
  setHmValDraft: (val: string) => void;
  csFrameDraft: string;
  setCsFrameDraft: (val: string) => void;
  runAction: RunActionFn;
}

export const RuntimeStructureSections: React.FC<RuntimeStructureSectionsProps> = ({
  selectedHashMap,
  selectedCallStack,
  hmKeyDraft,
  setHmKeyDraft,
  hmValDraft,
  setHmValDraft,
  csFrameDraft,
  setCsFrameDraft,
  runAction,
}) => (
  <>
    {/* HASHMAP / HASHSET */}
    {selectedHashMap && (
      <>
        <span
          data-testid="ctx-selected-label"
          style={{
            padding: "0 8px",
            fontSize: "12px",
            fontWeight: 600,
            color: "#2563eb",
            whiteSpace: "nowrap",
          }}
        >
          {selectedHashMap.label || selectedHashMap.id}
        </span>
        <Divider />
        <input
          type="text"
          data-testid="ctx-hm-key-input"
          aria-label="Key"
          placeholder="key"
          value={hmKeyDraft}
          onChange={(e) => setHmKeyDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              runAction("hashmap_put", {
                mapId: selectedHashMap.id,
                key: hmKeyDraft,
                ...(selectedHashMap.variant === "map"
                  ? { value: parsePrimitiveInput(hmValDraft) }
                  : {}),
              });
            }
          }}
          style={{ ...compactInputStyle, width: "52px" }}
        />
        {selectedHashMap.variant === "map" && (
          <input
            type="text"
            data-testid="ctx-hm-val-input"
            aria-label="Value"
            placeholder="val"
            value={hmValDraft}
            onChange={(e) => setHmValDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                runAction("hashmap_put", {
                  mapId: selectedHashMap.id,
                  key: hmKeyDraft,
                  value: parsePrimitiveInput(hmValDraft),
                });
              }
            }}
            style={{ ...compactInputStyle, width: "48px" }}
          />
        )}
        <button
          type="button"
          data-testid="ctx-hm-put-btn"
          onClick={() =>
            runAction("hashmap_put", {
              mapId: selectedHashMap.id,
              key: hmKeyDraft,
              ...(selectedHashMap.variant === "map"
                ? { value: parsePrimitiveInput(hmValDraft) }
                : {}),
            })
          }
          style={toolbarBtnStyle(true)}
        >
          {selectedHashMap.variant === "set" ? "+ Add" : "Put"}
        </button>
        <button
          type="button"
          data-testid="ctx-hm-lookup-btn"
          onClick={() =>
            runAction("hashmap_lookup", {
              mapId: selectedHashMap.id,
              key: hmKeyDraft,
            })
          }
          style={toolbarBtnStyle()}
        >
          Lookup
        </button>
      </>
    )}

    {/* CALL STACK */}
    {selectedCallStack && (
      <>
        <span
          data-testid="ctx-selected-label"
          style={{
            padding: "0 8px",
            fontSize: "12px",
            fontWeight: 600,
            color: "#2563eb",
            whiteSpace: "nowrap",
          }}
        >
          {selectedCallStack.label || selectedCallStack.id}
        </span>
        <Divider />
        <input
          type="text"
          data-testid="ctx-cs-frame-input"
          aria-label="Call frame signature"
          placeholder="dfs(node)"
          value={csFrameDraft}
          onChange={(e) => setCsFrameDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              const m = csFrameDraft.trim().match(/^([^(]+)\((.*)\)$/);
              runAction("call_stack_push", {
                stackId: selectedCallStack.id,
                fnName: m ? m[1].trim() : csFrameDraft.trim() || "fn",
                argsSummary: m ? m[2].trim() : "",
              });
            }
          }}
          style={{ ...compactInputStyle, width: "92px" }}
        />
        <button
          type="button"
          data-testid="ctx-cs-push-btn"
          onClick={() => {
            const m = csFrameDraft.trim().match(/^([^(]+)\((.*)\)$/);
            runAction("call_stack_push", {
              stackId: selectedCallStack.id,
              fnName: m ? m[1].trim() : csFrameDraft.trim() || "fn",
              argsSummary: m ? m[2].trim() : "",
            });
          }}
          style={toolbarBtnStyle(true)}
        >
          Push
        </button>
        <button
          type="button"
          data-testid="ctx-cs-pop-btn"
          aria-disabled={selectedCallStack.frames.length === 0}
          onClick={() => {
            if (selectedCallStack.frames.length === 0) return;
            runAction("call_stack_pop", { stackId: selectedCallStack.id });
          }}
          style={toolbarBtnStyle(
            false,
            false,
            selectedCallStack.frames.length === 0,
          )}
        >
          Return
        </button>
      </>
    )}

  </>
);
