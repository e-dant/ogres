# Ogres under /ogres/

The landing page is at https://quizzical-instrument.com/ogres/ and the
tabletop is at `/ogres/play`. Everyone in a room must use this deployment.
Room codes from other servers belong to those servers.

On the VPS, run these commands from the fork checkout to update the static site.

```sh
docker build -f deploy/frontend.dockerfile -t ogres-subpath \
  --build-arg VERSION=latest \
  --build-arg SERVER_SOCKET_URL=wss://quizzical-instrument.com/ogres/ws .
sh deploy/install-client.sh
```

For initial setup, build the relay and attach it to the reverse proxy's Docker
network. No host port is needed. Replacing this container closes active rooms.

```sh
docker build -f deploy/backend.dockerfile -t ogres-server .
docker run -d --restart unless-stopped --network exsoteria_net \
  --name ogres-server ogres-server
cp deploy/ogres.locations /opt/nginx-sites/
```

Keep the following inside the shared HTTPS apex server block when redeploying
the proxy. The existing mounts expose /opt/sites as /srv/sites and
/opt/nginx-sites as /etc/nginx/sites. The proxy defines $connection_upgrade.

```nginx
include /etc/nginx/sites/ogres.locations;
location / { return 308 https://exsoteria.quizzical-instrument.com$request_uri; }
```

Validate with `docker exec exsoteria-nginx nginx -t` before reloading.

## Safari smoke test

With Playwright and its WebKit browser installed, run
`node bin/check-safari.cjs`. To join from iPhone Safari as well, set
`HOLD_SECONDS=120` and open the printed invitation during that interval.
Check that the map and three player tabs appear and the host-only scene
controls are absent.

Set `CHECK_RETRY=1` to also simulate a stalled initial snapshot in WebKit.

## Joining original v0.2.5 rooms

The `r=v0.2.5` client uses the upstream relay through nginx. For an original
invitation, keep its query string and replace the base with
`https://quizzical-instrument.com/ogres/play`. To rebuild the compatibility
assets from the fork checkout, run the following and copy the resulting
v0.2.5 directory into /opt/sites/ogres/release/ on the server.

```sh
git fetch https://github.com/samcf/ogres.git gh-pages
python3 deploy/compat.py /tmp/ogres-releases
```

Keep WebSocket compression disabled on both routes. The Safari failure was
reproduced with a 167,686-byte map message and verified using a separate
v0.2.5 room on the original server.
