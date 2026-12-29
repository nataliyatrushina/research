-- Quarto's embedded Lua renders static HTML. Source JSON stays out of docs.
local function read_data(name)
  local file = assert(io.open("data/" .. name .. ".json", "r"))
  local content = file:read("*a")
  file:close()
  return quarto.json.decode(content)
end

local catalogue, groups = {}, {}
for _, paper in ipairs(read_data("publications")) do
  if paper.doi then
    assert(paper.doi:match("^10%.%d+/[%w%._/-]+$"), "Invalid DOI " .. paper.doi)
    assert(not catalogue[paper.doi], "Duplicate DOI " .. paper.doi)
    catalogue[paper.doi] = paper
  end
  for _, group in ipairs(paper.groups) do
    groups[group] = groups[group] or {}
    table.insert(groups[group], paper)
  end
end

-- The catalogue retains all supplied names even when the byline is shortened.
local function byline(authors)
  local first_three = authors:match("^([^,]+, [^,]+, [^,]+), ")
  if first_three then authors = first_three .. ", et al." end
  return authors:gsub("(Trushina NI?)", "[%1]{.portfolio-author}")
end

local function citation(p)
  local text = p.manuscript
  if p.doi then
    text = byline(p.authors) .. " [" .. p.title .. "](https://doi.org/" .. p.doi .. "). "
      .. (p.lead or "") .. "*" .. p.journal .. "*" .. (p.between or ". ")
      .. p.published:sub(1,4) .. p.details
  end
  local blocks = pandoc.read(text, "markdown-raw_html-raw_tex").blocks
  assert(#blocks == 1 and blocks[1].t == "Para", "Each citation must be one paragraph")
  local block = blocks[1]
  return block:walk({Link = function(link)
    assert(link.target:match("^https://doi%.org/") or link.target:match("^https://github%.com/"),
      "Unapproved citation URL")
    if p.access or p.role then
      link.attributes["data-journal"] = p.journal
      link.attributes["data-year"] = p.published:sub(1,4)
      if p.access then link.attributes["data-access"] = p.access end
      if p.role then link.attributes["data-role"] = p.role end
    end
    return link
  end})
end

local function publications(group)
  local result = {}
  for _, paper in ipairs(assert(groups[group], "Unknown publication group " .. group)) do
    local block = citation(paper)
    if group == "abstracts" then
      table.insert(result, {pandoc.Plain(block.content)})
    else
      table.insert(result, pandoc.Div({block}, pandoc.Attr("", {"publication"})))
    end
  end
  if group == "abstracts" then return pandoc.BulletList(result) end
  return result
end

local months = {"Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"}
local function updates(archive)
  local rows = read_data("updates")
  for i, row in ipairs(rows) do
    row.order = i
    if row.doi then
      local paper = assert(catalogue[row.doi], "Missing publication " .. row.doi)
      assert(not row.date, "Use the publication date from the catalogue")
      row.date = paper.published
      row.url = "https://doi.org/" .. row.doi
    else
      local on_projects = row.target:match("^projects%.html#[%w%-]+$")
      assert(on_projects or row.target:match("^#[%w%-]+$"), "Expected a local project anchor")
      row.url = (archive and not on_projects and "index.html" or "") .. row.target
    end
    assert(row.date:match("^%d%d%d%d$") or row.date:match("^%d%d%d%d%-%d%d$")
      or row.date:match("^%d%d%d%d%-%d%d%-%d%d$"), "Expected an ISO date")
  end
  table.sort(rows, function(a, b)
    if a.date == b.date then return a.order < b.order end
    return a.date > b.date
  end)
  local blocks, year = {}, nil
  for i, row in ipairs(rows) do
    if not archive and i > 3 then break end
    local current = row.date:sub(1,4)
    if archive and year ~= current then
      table.insert(blocks, pandoc.Header(2, current, pandoc.Attr("year-" .. current)))
    end
    year = current
    local date = row.date:sub(1,7)
    local label = year
    if #date == 7 then
      local month = assert(months[tonumber(date:sub(6,7))], "Invalid month")
      label = archive and month or month .. " " .. year
    end
    local before, link, after = row.text:match("^([^%[]*)%[([^%]]+)%]([^%[]*)$")
    assert(link, "Mark one link in the update with square brackets")
    local copy = pandoc.Span({pandoc.Str(before), pandoc.Link(link, row.url), pandoc.Str(after)})
    local time = pandoc.RawInline("html", '<time datetime="' .. date .. '">' .. label .. '</time>')
    table.insert(blocks, pandoc.Para({time, pandoc.Space(), copy}))
  end
  return blocks
end

function Div(div)
  if div.classes:includes("paper-list") then return publications(div.attributes.group) end
  if div.classes:includes("update-list") then return updates(div.attributes.view == "archive") end
end
