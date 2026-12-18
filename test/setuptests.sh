#!/usr/bin/env bash

CLI=$1
PORT=$2
TESTURL=$3
URL=$4
PKG_MGR="${LUIGI_PKG_MGR:-npm}"

killWebserver() {
  PORT=$1
  SPAPID=`lsof -i :${PORT} | tail -n 1 | tr -s ' ' | cut -d ' ' -f 2`
  if [ "$SPAPID" == "" ]; then
    # Fallback
    # the [] is a workaround to prevent ps showing up itself
    # https://unix.stackexchange.com/questions/74185/how-can-i-prevent-grep-from-showing-up-in-ps-results
    SPAPID=$(eval "ps -A -ww | grep '[p]ort $PORT' | tr -s ' ' |  cut -d ' ' -f 1")
  fi

  if [ ! -z "$SPAPID" ]; then
    echo "Stopping webserver on port $PORT"
    kill $SPAPID;
    exit 0
  fi
}

waitForWebServer() {
  PORT=$1
  TESTURL=$2
  PROC=""

  while [ "$PROC" == "" ]
  do
    PROC=`lsof -i :${PORT} | tail -n 1 | tr -s ' ' | cut -d ' ' -f 2`
    echo $PROC
    sleep 15
  done

  cypress run --env url=$TESTURL --browser chrome
  killWebserver $PORT
}

# Create new folder for setup
cd ..
mkdir setupTestFolder && cd setupTestFolder

# Install necessary dependencies
$PKG_MGR install -g $CLI cypress@15.21.2 tar@latest

# Create Cypress Config
echo "module.exports = { e2e: { supportFile: false, video: false } };" > cypress.config.js
mkdir -p cypress/e2e
pwd
cp ../luigi/test/e2e-test-application/cypress/e2e/test3/0-setuptests/setup-test.cy.js ./cypress/e2e/setup-test.cy.js

#Run actual test
(set -e && waitForWebServer $PORT $TESTURL) & (
curl -s $URL > ./setup.sh &&
printf '\n' | source ./setup.sh test)