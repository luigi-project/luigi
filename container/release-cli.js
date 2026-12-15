const fs = require('fs');
const { execSync } = require('child_process');
const readline = require('readline');
const packageJson = require('./public/package.json');
const color = require('cli-color');

function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

const GITHUB_REPO = 'luigi-project/luigi';

/**
 * Runs the GitHub CLI and returns the parsed JSON output.
 * Requires `gh` to be installed and authenticated (`gh auth login`).
 */
function ghJson(args) {
  try {
    const out = execSync(`gh ${args}`, {
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return JSON.parse(out);
  } catch (error) {
    throw new Error(
      `GitHub CLI call failed (is gh installed and authenticated?): gh ${args}\n${error.stderr || error.message}`
    );
  }
}

/**
 * Latest releases (core and container), newest first.
 * The limit is high because container releases are interleaved with core releases.
 * @returns {Array<{tagName: string, publishedAt: string}>}
 */
const listReleases = () => ghJson(`release list --repo ${GITHUB_REPO} --limit 200 --json tagName,publishedAt`);

/**
 * Pull requests merged into the repository, newest first.
 * @returns {Array<Object>} PRs with number, title, url, author, labels, mergedAt
 */
const listMergedPullRequests = () =>
  ghJson(`pr list --repo ${GITHUB_REPO} --state merged --limit 500 --json number,title,url,author,labels,mergedAt`);

const logWarning = (str) => console.log(color.yellow.bold(str));
const logSuccess = (str) => console.log(color.green.bold(str));
const logError = (str) => console.log(color.redBright.bold(str));

/**
 * Fetch the container releases and return them in an array
 * @returns array of releases
 */
function getContainerReleases() {
  return listReleases().filter((release) => release.tagName.startsWith('container/v'));
}

/**
 * Get the current Date and return it in a yyy-mm-dd format for the header of a release in the changelog
 * @returns string with current date
 */
function getCurrentDate() {
  const currentDate = new Date();
  const year = currentDate.getFullYear();
  let month = (currentDate.getMonth() + 1).toString();
  let day = currentDate.getDate().toString();

  if (month.length < 2) {
    month = '0' + month;
  }
  if (day.length < 2) {
    day = '0' + day;
  }

  return `${year}-${month}-${day}`;
}

/**
 * Update package.json with new version
 * @param {*} version for the release
 */
function updateVersionInPgkJson(version) {
  packageJson.version = version;
  fs.writeFileSync('./public/package.json', JSON.stringify(packageJson, null, 4));
  logSuccess('Updated container/public/package.json');
}

/**
 * Formats a list of pull requests into a Markdown-compatible string.
 * Each pull request is converted into a string containing the PR number,
 * title, and user information, all formatted as a Markdown list item.
 *
 * @param {Array} pullRequests - An array of pull request objects.
 * @returns {string} A formatted string with each pull request as a Markdown list item.
 */
function formatPullRequests(pullRequests) {
  return pullRequests
    .map(
      (pr) => `* [#${pr.number}](${pr.url}) ${pr.title} ([@${pr.author.login}](https://github.com/${pr.author.login}))`
    )
    .join('\n');
}

/**
 * Categorizes a list of pull requests based on their labels and whether they have been merged since the last container release.
 *
 * @param {Array<Object>} pullRequests - An array of pull request objects to be categorized based on the label.
 * @param {Object} lastContainerRelease - An object representing the last container release.
 *
 * @returns {Object} An object containing four arrays that categorize the pull requests:
 *   - `breakingPulls`: An array of pull requests labeled as "breaking" changes.
 *   - `enhancementPulls`: An array of pull requests labeled as "enhancement".
 *   - `bugPulls`: An array of pull requests labeled as "bug".
 *   - `noLabelPulls`: An array of pull requests that are associated with the "container" label but don't have any of the specific labels ("breaking", "enhancement", "bug"). Should be checked manually.
 */
function categorizePullRequests(pullRequests, lastContainerRelease) {
  const categorizedPulls = {
    breakingPulls: [],
    enhancementPulls: [],
    bugPulls: [],
    noLabelPulls: []
  };

  pullRequests.forEach((pr) => {
    const labels = pr.labels.map((label) => label.name);

    if (labels.includes('container') && pr.mergedAt > lastContainerRelease.publishedAt) {
      if (labels.includes('breaking')) {
        categorizedPulls.breakingPulls.push(pr);
      } else if (labels.includes('bug')) {
        categorizedPulls.bugPulls.push(pr);
      } else if (labels.includes('enhancement')) {
        categorizedPulls.enhancementPulls.push(pr);
      } else {
        categorizedPulls.noLabelPulls.push(pr);
      }
    }
  });

  return categorizedPulls;
}

/**
 * Update package.json and add changes to changelog
 */
async function prepareRelease() {
  let lastContainerRelease;
  try {
    lastContainerRelease = getContainerReleases()[0];
  } catch (error) {
    logError(`Can not fetch container releases.\n${error.message}`);
    process.exit(1);
  }
  if (!lastContainerRelease) {
    logError('No previous container release (tag container/v...) found.');
    process.exit(1);
  }
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = color.bold.cyan(
    `Version you want to release (current version ${lastContainerRelease.tagName.replace('container/v', '')})? `
  );
  rl.question(question, async (version) => {
    if (compareVersions(packageJson.version, version) >= 0) {
      logWarning('Version already exists. Please check.');
      rl.close();
      return;
    } else if (version.startsWith('v')) {
      logWarning('Please type only a number, e.g. 1.3.0');
      rl.close();
      return;
    }

    updateVersionInPgkJson(version);

    try {
      const pullRequests = listMergedPullRequests();
      const { breakingPulls, enhancementPulls, bugPulls, noLabelPulls } = categorizePullRequests(
        pullRequests,
        lastContainerRelease
      );
      const containerBreakingChanges = formatPullRequests(breakingPulls);
      const containerEnhancementChanges = formatPullRequests(enhancementPulls);
      const containerBugChanges = formatPullRequests(bugPulls);
      const containerNoLabelChanges = formatPullRequests(noLabelPulls);

      const changelogPath = './CHANGELOG.md';

      //Add compare link to the end of the file
      const lastline = `\n[v${version}]: https://github.com/luigi-project/luigi/compare/${lastContainerRelease.tagName}...container/v${version}`;

      //read file before append last line to file, otherwise it will not be written
      fs.readFileSync(changelogPath, 'utf8');
      fs.appendFileSync(changelogPath, lastline, 'utf8', (err) => {
        console.log('Append lastline to Changelog', lastline);
        if (err) {
          logError('Cannot write compare link to the last line:', err);
          return;
        }
      });

      //Add the new release entry to the changelog after the comment (in the changelog)
      const newChangelog = `\n\n## [v${version}] (${getCurrentDate()})\n\n${
        containerBreakingChanges ? `#### ":boom: Breaking Change"\n${containerBreakingChanges}\n\n` : ''
      }${containerEnhancementChanges ? `#### :rocket: Added\n\n${containerEnhancementChanges}\n\n` : ''}${
        containerBugChanges ? `#### :bug: Fixed\n\n${containerBugChanges}\n\n` : ''
      }${containerNoLabelChanges ? `#### :internal: Issue with no label\n\n${containerNoLabelChanges}\n` : ''}`;
      fs.readFile(changelogPath, 'utf8', (err, data) => {
        if (err) {
          logError('Cannot read file when trying to add release to changelog file:', err);
          return;
        }

        const searchText = '<!--Generate the changelog using release cli. -->';

        //Find searchText and add after the searchText the new release to the changelog
        if (data.includes(searchText)) {
          const newData = data.replace(searchText, `${searchText}\n\n${newChangelog}`);
          fs.writeFile(changelogPath, newData, 'utf8', (err) => {
            if (err) {
              console.error('Cannot write data to file:', err);
              return;
            }
          });
        } else {
          console.log('The searchText (comment) was not found in CHANGELOG file.');
          return;
        }
      });

      logSuccess('Changelog updated successfully!');

      console.log(
        color.bold(`\nThen continue with the following steps:
              1. Run: npm run replace-version-in-docu
              2. Check and modify CHANGELOG.md entries
              3. Add and commit changed files
              4. Follow the rest of our internal release documentation
              `)
      );
    } catch (error) {
      logError('Error generating changelog:', error);
    }
    rl.close();
  });
}

prepareRelease();
