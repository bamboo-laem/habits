/** For inside a sheet, which covers the message that reports failures elsewhere. */
export const Failed = ({ children = 'That was not saved. Try again.' }: { children?: string }) =>
  <p className="failed" role="alert">{children}</p>;
