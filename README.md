# FanPower DTS

FanPower DTS is a full-stack futuristic multiplayer superhero technology system. It includes a Fastify backend, SQLite database, JWT authentication, WebSocket realtime events, game-state transitions, mission logic, character claiming, suit activation, power usage, rewards, and a DZJ master control endpoint.

## Required configuration

The application intentionally stops if required security configuration is missing. Set:

```bash
export JWT_SECRET="replace-with-at-least-32-characters"
```

Optional DZJ master registration requires:

```bash
export DZJ_INVITE_CODE="secure-master-invite"
```

## Run

```bash
npm install
JWT_SECRET="replace-with-at-least-32-characters" npm start
```

Open `http://localhost:3000`, create a hero, claim a character, enter the mission lobby, suit up, and use powers. To create a DZJ master account, register with the configured `DZJ_INVITE_CODE` and open the DZJ Master Control panel.

## Test

```bash
npm test
```
