const fs = require('fs');
const readline = require('readline');
const packageJson = require('./projects/client-support-angular/package.json');
const color = require('cli-color');

const logWarning = (str) => console.log(color.yellow.bold(str));
const logSuccess = (str) => console.log(color.green.bold(str));

function updateVersionInPkgJson(version) {
  packageJson.version = version;
  fs.writeFileSync('./projects/client-support-angular/package.json', JSON.stringify(packageJson, null, 2));
  logSuccess('Updated projects/client-support-angular/package.json');
}

function prepareRelease() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = color.bold.cyan(`Version you want to release (current version ${packageJson.version})? `);

  rl.question(question, (version) => {
    if (packageJson.version >= version) {
      logWarning('Version already exists. Please check.');
      rl.close();
      return;
    } else if (version.startsWith('v')) {
      logWarning('Please type only a number, e.g. 22.1.0');
      rl.close();
      return;
    }

    updateVersionInPkgJson(version);

    console.log(
      color.bold(`\nThen continue with the following steps:
              1. Generate the changelog (generate-changelog.sh)
              2. Add and commit changed files
              3. Follow the rest of our internal release documentation
              `)
    );
    rl.close();
  });
}

prepareRelease();
