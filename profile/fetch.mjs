// Reads public GitHub data into profile/data/github.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN set: skipping the fetch. Cards will use existing or sample data.');
  process.exit(0);
}
const root = new URL('./', import.meta.url);
const { username: login } = JSON.parse(await readFile(new URL('config.json', root)));

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': login },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors || !body.data) {
    throw new Error(`GitHub API ${res.status}: ${JSON.stringify(body.errors ?? body)}`);
  }
  return body.data;
}

const { user } = await gql(
  `query($login:String!){ user(login:$login){
    id followers{totalCount} pullRequests{totalCount} issues{totalCount}
    contributionsCollection{ contributionCalendar{ totalContributions
      weeks{ contributionDays{ date contributionCount contributionLevel } } } } } }`,
  { login },
);
if (!user) throw new Error(`No GitHub user called ${login}`);

// Commits = commits by this user on the default branch of their own public repos.
const repos = [];
for (let cursor = null, more = true; more; ) {
  const page = (await gql(
    `query($login:String!,$id:ID!,$cursor:String){ user(login:$login){
      repositories(first:50, after:$cursor, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false){
        pageInfo{hasNextPage endCursor}
        nodes{ stargazerCount
          languages(first:50){ edges{ size node{name} } }
          defaultBranchRef{ target{ ... on Commit{ history(author:{id:$id}){totalCount} } } } } } } }`,
    { login, id: user.id, cursor },
  )).user.repositories;
  repos.push(...page.nodes);
  more = page.pageInfo.hasNextPage;
  cursor = page.pageInfo.endCursor;
}

const languages = {};
for (const r of repos) for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const cal = user.contributionsCollection.contributionCalendar;
const data = {
  commits: repos.reduce((n, r) => n + (r.defaultBranchRef?.target?.history?.totalCount ?? 0), 0),
  prs: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars: repos.reduce((n, r) => n + r.stargazerCount, 0),
  repos: repos.length,
  followers: user.followers.totalCount,
  languages,
  total: cal.totalContributions,
  days: cal.weeks.flatMap((w) => w.contributionDays)
    .map((d) => ({ date: d.date, count: d.contributionCount, level: LEVEL[d.contributionLevel] ?? 0 })),
};
await mkdir(new URL('data/', root), { recursive: true });
await writeFile(new URL('data/github.json', root), JSON.stringify(data, null, 1));
console.log(`Fetched ${data.total} contributions, ${data.commits} commits, ${data.repos} repos.`);
