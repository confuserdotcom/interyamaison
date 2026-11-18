/** an outside service refused or failed; `service` names which one, for the services page and logs */
export class IntegrationError extends Error {
  constructor(public service: string, message: string) { super(`${service}: ${message}`); this.name = "IntegrationError"; }
}
