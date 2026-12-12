FROM node:24-bookworm-slim
WORKDIR /app
ENV PORT=3000 BIND_HOST=0.0.0.0 DATA_DIR=/data TZ=Asia/Kolkata
RUN mkdir -p /data && chown node:node /data
COPY package.json server.js flights.js index.html script.js style.css ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
