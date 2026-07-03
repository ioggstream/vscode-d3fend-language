NAME=$(jq .name< package.json)
NAME=${NAME//\"/}
VERSION=$(jq .version < package.json)
VERSION=${VERSION//\"/}
docker build . -t vscode-d3fend-language
docker create --name deleteme-vscode-d3fend-language vscode-d3fend-language
docker cp deleteme-vscode-d3fend-language:/app/${NAME}-${VERSION}.vsix .
docker rm deleteme-vscode-d3fend-language
zipinfo -1 ${NAME}-${VERSION}.vsix
