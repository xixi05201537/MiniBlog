FROM oven/bun:1.5.0-slim AS runtime

FROM runtime AS build
WORKDIR /src
COPY *.js ./
COPY admin/app.js admin/style.css ./admin/
RUN bun build app.js --target=node --external=bun:sqlite --external=./store.js --minify --outfile=/bundle/app.js
RUN bun build admin/app.js admin/style.css --target=browser --minify --outdir=/bundle/admin

RUN mkdir -p /rootfs/usr/local/bin /rootfs/lib64 /rootfs/lib /rootfs/etc/ssl/certs /rootfs/usr/share /rootfs/tmp /rootfs/data
RUN cp /usr/local/bin/bun /rootfs/usr/local/bin/ && cp -L /lib64/ld-linux-x86-64.so.2 /rootfs/lib64/ && cp -L /lib/x86_64-linux-gnu/libc.so.6 /lib/x86_64-linux-gnu/libpthread.so.0 /lib/x86_64-linux-gnu/libdl.so.2 /lib/x86_64-linux-gnu/libm.so.6 /lib/x86_64-linux-gnu/libnss_*.so.2 /lib/x86_64-linux-gnu/libresolv.so.2 /rootfs/lib/
RUN cp /etc/ssl/certs/ca-certificates.crt /rootfs/etc/ssl/certs/ && cp /etc/passwd /etc/group /etc/nsswitch.conf /rootfs/etc/ && cp -a /usr/share/zoneinfo /rootfs/usr/share/ && cp -a /usr/share/doc/libc6 /rootfs/usr/share/ && chmod 1777 /rootfs/tmp && chown bun:bun /rootfs/data && chmod 750 /rootfs/data

FROM scratch
COPY --from=build /rootfs/ /
LABEL org.opencontainers.image.title="MiniBlog" org.opencontainers.image.version="2.0.0"
ENV BLOG_HOST=0.0.0.0 PORT=3210 BLOG_DATA=/data BLOG_TZ=Asia/Shanghai
WORKDIR /app
COPY --from=build /bundle/ ./
COPY store.js backup.js recover.js ./
COPY admin/index.html ./admin/
COPY themes/cactus/layout.html themes/cactus/style.css themes/cactus/theme.json ./themes/cactus/
USER 1000:1000
VOLUME ["/data"]
EXPOSE 3210
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD ["/usr/local/bin/bun", "-e", "const r=await fetch('http://127.0.0.1:'+process.env.PORT+'/');process.exit(r.ok?0:1)"]
ENTRYPOINT ["/usr/local/bin/bun"]
CMD ["/app/app.js"]
