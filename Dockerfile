# Pin the entire distribution, including libc, certificates and timezone data.
FROM oven/bun:1.5.0-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d AS runtime

# No project inputs in this stage. Normalize timestamps even on a cold CI runner.
FROM runtime AS rootfs
RUN mkdir -p /rootfs/usr/local/bin /rootfs/lib64 /rootfs/lib /rootfs/etc/ssl/certs /rootfs/usr/share /rootfs/tmp /rootfs/data /rootfs/app
RUN cp /usr/local/bin/bun /rootfs/usr/local/bin/ && cp -L /lib64/ld-linux-x86-64.so.2 /rootfs/lib64/ && cp -L /lib/x86_64-linux-gnu/libc.so.6 /lib/x86_64-linux-gnu/libpthread.so.0 /lib/x86_64-linux-gnu/libdl.so.2 /lib/x86_64-linux-gnu/libm.so.6 /lib/x86_64-linux-gnu/libnss_*.so.2 /lib/x86_64-linux-gnu/libresolv.so.2 /rootfs/lib/
RUN cp /etc/ssl/certs/ca-certificates.crt /rootfs/etc/ssl/certs/ && cp /etc/passwd /etc/group /etc/nsswitch.conf /rootfs/etc/ && cp -a /usr/share/zoneinfo /rootfs/usr/share/ && cp -a /usr/share/doc/libc6 /rootfs/usr/share/ && chmod 1777 /rootfs/tmp && chown bun:bun /rootfs/data && chmod 750 /rootfs/data

RUN find /rootfs -exec touch -h -d @0 {} +

FROM scratch AS base
COPY --from=rootfs /rootfs/ /

FROM runtime AS build
WORKDIR /src
COPY *.js ./
RUN bun build app.js --target=node --external=bun:sqlite --external=./store.js --minify --outfile=/server/app/app.js
COPY store.js backup.js recover.js /server/app/
COPY admin/app.js admin/style.css ./admin/
RUN bun build admin/app.js admin/style.css --target=browser --minify --outdir=/panel/app/admin
COPY admin/index.html /panel/app/admin/
COPY themes/cactus/layout.html themes/cactus/style.css themes/cactus/theme.json /theme/app/themes/cactus/
# Include /app in each source tree so COPY preserves its timestamp too.
RUN find /server /panel /theme -type f -exec chmod 644 {} + && find /server /panel /theme -exec touch -h -d @0 {} +

FROM base AS production
LABEL org.opencontainers.image.title="MiniBlog" org.opencontainers.image.version="2.0.0"
ENV BLOG_HOST=0.0.0.0 PORT=3210 BLOG_DATA=/data BLOG_TZ=Asia/Shanghai
COPY --from=build /server/ /
COPY --from=build /panel/ /
COPY --from=build /theme/ /
WORKDIR /app
USER 1000:1000
VOLUME ["/data"]
EXPOSE 3210
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD ["/usr/local/bin/bun", "-e", "const r=await fetch('http://127.0.0.1:'+process.env.PORT+'/');process.exit(r.ok?0:1)"]
ENTRYPOINT ["/usr/local/bin/bun"]
CMD ["/app/app.js"]
