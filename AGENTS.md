# AGENTS.md

## Project overview

The Other Score is an interactive football emissions quiz.

> Every match has two scores. One on the pitch, one for the planet.

For one football match, users estimate:

1. Driving around the Earth by car.
2. Flights from Brussels to New York.
3. Warm showers.
4. Trees absorbing CO2 for one year.
5. Full smartphone charges.

The results compare a user's estimates with community averages and scientifically validated reference values. Use only approved scientific sources and values; do not invent reference values or answer ranges.

## Architecture

- Backend: Node.js and Express, with MongoDB accessed through Mongoose.
- Provide a REST API and WebSockets for real-time community statistics.
- Frontend: Vue.js, Three.js and the Fetch API, for desktop. Keep frontend presentation and 3D visualization separate from backend validation, persistence and API logic.
- Do not assume or invent API endpoints, payloads, or other contracts not specified by the issue or existing code.

## Development workflow

- Follow the assigned GitHub issue and its acceptance criteria.
- Review the relevant existing code before making changes.
- Explain the implementation plan before writing code.
- Keep changes within the issue's scope; do not modify unrelated files.
- Avoid unnecessary dependencies and overengineering.
- Ask for clarification when requirements are unclear.

## Backend code standards

- Write clear, maintainable code in English; use descriptive names and small, focused functions.
- Validate all client-provided input on the server. Never rely on frontend validation for security or data integrity.
- Handle validation and runtime errors explicitly. Return safe error information to clients; do not expose stack traces, secrets, or sensitive data. Log useful diagnostic details without logging secrets.
- Use Mongoose consistently with existing project patterns; preserve data integrity and validate data before persistence.
- Read secrets and configuration from environment variables. Never hardcode credentials or commit secrets.
- Add or update automated tests for new or changed functionality, including relevant validation and error cases.

## Git and release workflow

- Never work directly on the main branch; use a separate branch for each issue.
- Make small, meaningful commits. Do not commit or push without explicit approval.
- Do not merge pull requests automatically.
- Do not deploy without explicit approval.
- Do not make major architectural changes without approval.

## Validation and reporting

- Run relevant automated tests and verify the issue's acceptance criteria before marking work complete.
- Report known limitations, errors and unresolved problems.
- Never claim untested functionality works.
