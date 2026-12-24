import { Field } from './Field';

interface Props {
  value: string;
  error: string | undefined;
  onChange: (cue: string) => void;
}

/** What a habit follows, so that it is remembered without a reminder. */
export const CueField = (props: Props) =>
  <Field label="Cue: when, or after what?" placeholder="After breakfast" maxLength={60} autoCapitalize="sentences" {...props} />;
