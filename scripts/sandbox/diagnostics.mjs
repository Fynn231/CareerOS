// CLI output can contain local keys and connection strings. Match known
// signatures but return only static messages, never the command output.
export function sandboxFailure(program, step, result) {
  const message = String(result.stderr ?? '')+' '+String(result.stdout ?? '');
  const cause =
    result.error?.code==='ENOENT' ? 'Required CLI unavailable.' :
    /no space left|disk full|ENOSPC/i.test(message) ? 'Insufficient disk space. Stop before retrying.' :
    /exec format error|failed to stat parent/i.test(message) ? 'Local image may be incomplete. See docs/sandbox.md.' :
    /port is already allocated|address already in use/i.test(message) ? 'Port occupied. Check for an earlier disposable stack.' :
    /cannot connect to the docker daemon|docker.sock/i.test(message) ? 'Local Docker socket unavailable.' :
    /SQLSTATE|failed to apply migration/i.test(message) ? 'Migration failed. Check local replay with a fresh database.' :
    /not a valid config|invalid config|decoding failed/i.test(message) ? 'Check the Supabase CLI version and sandbox config.' :
    'Check local Docker and CLI availability.';
  return 'Local '+program+' '+step+' failed. '+cause;
}
