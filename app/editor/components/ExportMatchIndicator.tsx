import { IconZoomIn } from "@tabler/icons-react";

export function ExportMatchIndicator({ disabled, inspect }: { disabled: boolean; inspect: () => void }) {
  return (
    <button type="button" disabled={disabled} className="ui-focus inline-flex items-center gap-2 rounded-[10px] bg-[var(--ui-control)] px-3 py-2 text-[13px] font-medium hover:brightness-110" onClick={inspect}>
      <IconZoomIn size={16} />Preview export
    </button>
  );
}
