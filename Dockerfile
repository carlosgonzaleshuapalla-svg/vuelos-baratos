FROM node:24-alpine
WORKDIR /app
COPY servidor.mjs ./
COPY public ./public
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data
EXPOSE 8080
# corre como root a propósito: el volumen /data de Fly se monta como root
CMD ["node", "servidor.mjs"]
