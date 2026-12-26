import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'profile', 'config.json');
const OUTPUT_PATH = path.join(ROOT, 'profile', 'data', 'github.json');

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const USER_QUERY = `
  query($login: String!, $after: String) {
    user(login: $login) {
      login
      followers {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
              weekday
            }
          }
        }
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      repositories(
        first: 100
        ownerAffiliations: OWNER
        privacy: PUBLIC
        isFork: false
        after: $after
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function graphql(token, query, variables) {
  const res = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Kira-2411-profile-cards',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub GraphQL API returned ${res.status}: ${text}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GitHub GraphQL error: ${json.errors.map((e) => e.message).join('; ')}`);
  }
  return json.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('GITHUB_TOKEN is not set. Skipping GitHub data fetch; render will use sample data.');
    process.exit(0);
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;

  let after = null;
  let userSnapshot = null;
  let stars = 0;
  const languageMap = new Map();

  while (true) {
    const data = await graphql(token, USER_QUERY, { login: username, after });
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${username}" not found.`);
    }

    if (!userSnapshot) {
      userSnapshot = user;
    }

    for (const repo of user.repositories.nodes ?? []) {
      stars += repo.stargazerCount ?? 0;
      for (const edge of repo.languages?.edges ?? []) {
        const langName = edge.node?.name;
        if (!langName) continue;
        const prev = languageMap.get(langName) ?? {
          name: langName,
          color: edge.node.color || '#888888',
          size: 0,
        };
        prev.size += edge.size ?? 0;
        languageMap.set(langName, prev);
      }
    }

    const pageInfo = user.repositories.pageInfo;
    if (pageInfo?.hasNextPage && pageInfo.endCursor) {
      after = pageInfo.endCursor;
    } else {
      break;
    }
  }

  const cc = userSnapshot.contributionsCollection;
  const calendar = cc.contributionCalendar;
  const days = (calendar.weeks ?? []).flatMap((w) => w.contributionDays ?? []);

  const languages = Array.from(languageMap.values()).sort((a, b) => b.size - a.size);

  const output = {
    fetchedAt: new Date().toISOString(),
    username,
    stats: {
      commits: (cc.totalCommitContributions ?? 0) + (cc.restrictedContributionsCount ?? 0),
      prs: Math.max(userSnapshot.pullRequests?.totalCount ?? 0, cc.totalPullRequestContributions ?? 0),
      issues: Math.max(userSnapshot.issues?.totalCount ?? 0, cc.totalIssueContributions ?? 0),
      stars,
      repos: userSnapshot.repositories?.totalCount ?? 0,
      followers: userSnapshot.followers?.totalCount ?? 0,
    },
    calendar: {
      totalContributions: calendar.totalContributions ?? days.reduce((s, d) => s + d.contributionCount, 0),
      weeks: calendar.weeks ?? [],
    },
    languages,
  };

  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for ${username} to ${path.relative(ROOT, OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
