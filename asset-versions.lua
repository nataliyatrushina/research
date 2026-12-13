-- Give returning visitors a new URL when a local asset changes.
local function version(path)
  local file = assert(io.open(path, "rb"))
  local content = file:read("*a")
  file:close()
  return path .. "?v=" .. pandoc.utils.sha1(content:gsub("\r\n", "\n")):sub(1, 12)
end

local urls = {}
for _, path in ipairs({
  "assets/d3.min.js", "assets/graph-layout.js", "assets/overview.js",
  "assets/knowledge-graph.js", "data/overview.json", "data/knowledge_graph.json"
}) do
  urls[path] = version(path)
end

function RawBlock(block)
  if block.format ~= "html" then return end
  block.text = block.text:gsub('src="([^"]+)"', function(path)
    if urls[path] then return 'src="' .. urls[path] .. '"' end
  end)
  return block
end

function Meta()
  quarto.doc.include_text("in-header", '<link rel="stylesheet" href="' .. version("styles.css") .. '">')
end
