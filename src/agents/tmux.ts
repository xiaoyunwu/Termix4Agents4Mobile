const format = "#{uid}/#{pid}/#{start_time}/#{session_id}";
const identity = /^\d+\/\d+\/\d+\/\$\d+$/;
export const listSessions = `PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" LC_ALL=C tmux -L default -N list-sessions -F '${format} #{session_name}'`;

export function sessions(output: string) {
  return output.split(/\r?\n/).flatMap((row) => {
    const space = row.indexOf(" ");
    const target = row.slice(0, space);
    const name = row.slice(space + 1);
    return space > 0 &&
      identity.test(target) &&
      name &&
      !/[\x00-\x1f\x7f]/.test(name)
      ? [{ target, name }]
      : [];
  });
}

// Never interpolate a session label into a shell command. Verify the server
// generation and session ID inside tmux, including on network reconnect.
export function attach(target: string) {
  if (!identity.test(target)) throw Error("Invalid session identity");
  const id = target.split("/")[3];
  const session = "'\\" + id + "'";
  const command = [
    `set-option -t ${session} status on`,
    `set-option -t ${session} status-style default`,
    `set-option -t ${session} 'status-format[0]' ' '`,
    `attach-session -t ${session}`,
  ].join(" ; ");
  return `PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" exec tmux -L default -N if-shell -F -t '${id}' '#{==:${format},${target}}' "${command}" 'display-message -p stale'`;
}
