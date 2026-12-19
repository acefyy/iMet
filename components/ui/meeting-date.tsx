import { DatePicker } from "@/components/ephemera/date-picker";
import { dateSchema } from "@/lib/domain/validation";

interface MeetingDateProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

// Meeting dates are calendar days, so keep parsing and formatting in local time.
export function MeetingDate({ label, value, onChange }: MeetingDateProps) {
  const parsed = dateSchema.safeParse(value);
  const selected = parsed.success && parsed.data ? new Date(`${parsed.data}T12:00:00`) : undefined;

  return <DatePicker label={label} value={selected} onChange={(date) => {
    if (!date) return onChange("");
    const year = String(date.getFullYear()).padStart(4, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    onChange(`${year}-${month}-${day}`);
  }} />;
}
