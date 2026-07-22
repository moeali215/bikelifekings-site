<?php
/**
 * BIKELIFE community high-score API for GoDaddy Linux hosting.
 * POST JSON: { "name": "MOE", "bike": "UBEE", "score": 8700 }
 * GET  → same as scores.json
 */
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

$file = __DIR__ . '/scores.json';
$bikes = ['UBEE', 'TUTTI', 'YOZZIE', 'BANSHEE', 'G4'];
$maxEntries = 50;

function respond($code, $payload) {
  http_response_code($code);
  echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
  exit;
}

function load_scores($file) {
  if (!file_exists($file)) {
    return ['updatedAt' => gmdate('c'), 'entries' => []];
  }
  $raw = file_get_contents($file);
  $data = json_decode($raw, true);
  if (!is_array($data)) {
    return ['updatedAt' => gmdate('c'), 'entries' => []];
  }
  if (!isset($data['entries']) || !is_array($data['entries'])) {
    $data['entries'] = [];
  }
  return $data;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  respond(200, load_scores($file));
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  respond(405, ['error' => 'Method not allowed']);
}

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) {
  respond(400, ['error' => 'Invalid JSON']);
}

$name = strtoupper(trim(preg_replace('/[^A-Za-z0-9 _\\-.]/', '', (string)($body['name'] ?? ''))));
$name = substr($name, 0, 16);
$bike = strtoupper(trim((string)($body['bike'] ?? 'UBEE')));
$score = (int)($body['score'] ?? 0);

if (strlen($name) < 2) {
  respond(400, ['error' => 'Name too short']);
}
if (!in_array($bike, $bikes, true)) {
  respond(400, ['error' => 'Invalid bike']);
}
if ($score < 100 || $score > 9999999) {
  respond(400, ['error' => 'Score out of range']);
}

// Soft anti-spam: reject absurdly huge jumps over current #1 in one post.
$data = load_scores($file);
$entries = $data['entries'];
$top = 0;
foreach ($entries as $entry) {
  $top = max($top, (int)($entry['score'] ?? 0));
}
if ($top > 0 && $score > $top * 3 && $score > 50000) {
  respond(400, ['error' => 'Score looks unreal — try a real run']);
}

$entries[] = [
  'name' => $name,
  'bike' => $bike,
  'score' => $score,
  'at' => gmdate('c'),
];

usort($entries, function ($a, $b) {
  return ((int)$b['score']) <=> ((int)$a['score']);
});
$entries = array_slice($entries, 0, $maxEntries);

$payload = [
  'updatedAt' => gmdate('c'),
  'entries' => $entries,
];

$fp = fopen($file, 'c+');
if (!$fp) {
  respond(500, ['error' => 'Cannot open scores file — set api/ writable on GoDaddy']);
}
flock($fp, LOCK_EX);
ftruncate($fp, 0);
fwrite($fp, json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

respond(200, $payload);
