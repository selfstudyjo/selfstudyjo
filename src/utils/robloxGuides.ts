// src/utils/robloxGuides.ts
//
// The FIXED, predefined guides for getting a creation from this kit into Roblox
// and selling it. Each step names a target in the mock UI (GuidePlayer.vue) so an
// animated cursor can move to it, click it, type into it or open a menu. The AI
// adds advice ON TOP of these (title, description, price, launch plan); it never
// replaces them, because the steps have to be right and a model can be wrong.
//
// Roblox changes menus, fees and eligibility rules over time. Every guide says to
// trust what Studio and the Creator Hub show today when they disagree with this.

export type GuideScene = 'studio' | 'hub' | 'kit';
export type GuideAction = 'click' | 'rightclick' | 'dblclick' | 'type' | 'drag' | 'key' | 'look';

export interface GuideStep {
  title: string;
  text: string;
  scene: GuideScene;
  target?: string;
  action?: GuideAction;
  ribbon?: 'HOME' | 'MODEL' | 'AVATAR' | 'TEST' | 'VIEW';
  menu?: { at: string; items: string[]; pick: string };
  dialog?: 'publish' | 'assetconfig' | 'importer' | 'filepicker' | 'gamesettings';
  hubPage?: 'creations' | 'experience' | 'passes' | 'pass' | 'avatar' | 'store';
  typeText?: string;
  key?: string;
  code?: string;
}

export interface Guide {
  id: string;
  title: string;
  icon: string;
  for: 'item' | 'map' | 'both';
  summary: string;
  steps: GuideStep[];
}

const GAMEPASS_CODE = `-- Server Script in ServerScriptService: give the item to game pass owners
local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local PASS_ID = 0 -- paste your Game Pass ID here
local item = game:GetService("ServerStorage"):WaitForChild("MyItem") -- your Tool

local function give(player)
	local ok, owns = pcall(MarketplaceService.UserOwnsGamePassAsync, MarketplaceService, player.UserId, PASS_ID)
	if ok and owns then item:Clone().Parent = player:WaitForChild("Backpack") end
end
Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function() give(player) end)
end)
MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player, id, bought)
	if bought and id == PASS_ID then give(player) end
end)`;

export const GUIDES: Guide[] = [
  {
    id: 'import-model', title: 'Import your model into Roblox Studio', icon: '📥', for: 'both',
    summary: 'Bring the .rbxmx file from Create Item or Map Builder into a place and check it.',
    steps: [
      { title: 'Export from the kit', scene: 'kit', target: 'kit.export', action: 'click', text: 'In Create Item or Map Builder, press "Export .rbxmx". The file keeps every part, script and stat.' },
      { title: 'Open Roblox Studio', scene: 'studio', target: 'viewport', action: 'look', text: 'Open Roblox Studio and open a place (a new Baseplate is fine). Make sure the Explorer and Properties windows are visible (View tab).' },
      { title: 'Right-click the destination', scene: 'studio', target: 'exp.workspace', action: 'rightclick', menu: { at: 'exp.workspace', items: ['Insert Object', 'Insert from File...', 'Paste Into', 'Group'], pick: 'Insert from File...' }, text: 'In the Explorer, right-click Workspace (for a Tool such as a sword, use StarterPack instead) and choose "Insert from File...".' },
      { title: 'Choose the file', scene: 'studio', dialog: 'filepicker', target: 'dlg.file', action: 'dblclick', text: 'Select the .rbxmx file you exported and press Open. The model appears in the Explorer and in the 3D view.' },
      { title: 'Check it', scene: 'studio', target: 'exp.model', action: 'click', text: 'Select the model in the Explorer. Its parts are named, anchored where they should be, and the Configuration folder holds the stats you can edit.' },
      { title: 'Test it', scene: 'studio', ribbon: 'TEST', target: 'rib.play', action: 'click', key: 'F5', text: 'On the Test tab press Play (F5). Walk to the object and try it. Press Stop (Shift+F5) when done.' },
    ],
  },
  {
    id: 'import-3d', title: 'Import a 3D mesh (OBJ / GLB / FBX)', icon: '🧊', for: 'item',
    summary: 'For avatar items and custom meshes: the Import 3D tool turns a mesh file into a MeshPart.',
    steps: [
      { title: 'Export the mesh', scene: 'kit', target: 'kit.mesh', action: 'click', text: 'In Create Item press "Export GLB" (keeps colors) or "Export OBJ". Imported files are already scaled to studs.' },
      { title: 'Open Import 3D', scene: 'studio', ribbon: 'HOME', target: 'rib.import3d', action: 'click', text: 'In Studio, on the Home tab, click "Import 3D".' },
      { title: 'Pick the file', scene: 'studio', dialog: 'filepicker', target: 'dlg.file', action: 'dblclick', text: 'Choose your .glb, .obj or .fbx file.' },
      { title: 'Review and import', scene: 'studio', dialog: 'importer', target: 'dlg.importbtn', action: 'click', text: 'The 3D Importer shows a preview and warnings. Keep "Anchored" on for props, check the scale, then press Import.' },
      { title: 'Check the triangle count', scene: 'studio', target: 'output', action: 'look', text: 'Keep meshes light: accessories need to stay under about 4,000 triangles, and fewer is faster on phones.' },
    ],
  },
  {
    id: 'test', title: 'Test like a player', icon: '🎮', for: 'both',
    summary: 'Play-test, read the Output window, and fix problems before publishing.',
    steps: [
      { title: 'Open the Output', scene: 'studio', ribbon: 'VIEW', target: 'rib.output', action: 'click', text: 'On the View tab turn on Output. Script errors appear here in red.' },
      { title: 'Play', scene: 'studio', ribbon: 'TEST', target: 'rib.play', action: 'click', key: 'F5', text: 'Test tab > Play (F5) spawns your character. Use the item, drive the vehicle, or run the whole map.' },
      { title: 'Read the Output', scene: 'studio', target: 'output', action: 'look', text: 'No red lines? Good. If something fails, the message names the script and line number.' },
      { title: 'Stop', scene: 'studio', ribbon: 'TEST', target: 'rib.stop', action: 'click', key: 'Shift+F5', text: 'Press Stop (Shift+F5). Changes made during Play are thrown away, so edit after stopping.' },
    ],
  },
  {
    id: 'sell-store', title: 'Sell a model on the Creator Store', icon: '🏪', for: 'both',
    summary: 'Save the model to Roblox and list it - free or paid - on the Creator Store.',
    steps: [
      { title: 'Right-click the model', scene: 'studio', target: 'exp.model', action: 'rightclick', menu: { at: 'exp.model', items: ['Cut', 'Copy', 'Duplicate', 'Group', 'Save to Roblox...', 'Export Selection...'], pick: 'Save to Roblox...' }, text: 'In the Explorer, right-click your model and choose "Save to Roblox...".' },
      { title: 'Name it', scene: 'studio', dialog: 'assetconfig', target: 'dlg.name', action: 'type', typeText: 'Dragon Fang Sword', text: 'Give it a clear title. Use the AI listing below for a title and description that sell.' },
      { title: 'Describe it', scene: 'studio', dialog: 'assetconfig', target: 'dlg.desc', action: 'type', typeText: 'Ready-to-use sword with damage, cooldown and swing script.', text: 'Say what it does, what is included (scripts, stats) and how to use it.' },
      { title: 'Distribute on the Creator Store', scene: 'studio', dialog: 'assetconfig', target: 'dlg.store', action: 'click', text: 'Turn on "Distribute on Creator Store" so others can find it.' },
      { title: 'Set a price', scene: 'studio', dialog: 'assetconfig', target: 'dlg.price', action: 'type', typeText: '2.99', text: 'Paid models need an eligible, ID-verified seller account; prices are in USD. If you are not eligible yet, list it free to build a reputation.' },
      { title: 'Submit', scene: 'studio', dialog: 'assetconfig', target: 'dlg.submit', action: 'click', text: 'Press Submit. Roblox moderates the asset; it appears on the Creator Store once approved.' },
      { title: 'Polish the listing', scene: 'hub', hubPage: 'store', target: 'hub.configure', action: 'click', text: 'On create.roblox.com, open Creations > Development Items > Models, pick the model and add thumbnails and tags.' },
    ],
  },
  {
    id: 'sell-gamepass', title: 'Sell an item in your game (Game Pass)', icon: '💎', for: 'item',
    summary: 'Players buy a Game Pass with Robux and your script gives them the item.',
    steps: [
      { title: 'Publish your game first', scene: 'studio', target: 'menu.file', action: 'click', menu: { at: 'menu.file', items: ['New', 'Open from File...', 'Save to File', 'Publish to Roblox', 'Publish to Roblox As...'], pick: 'Publish to Roblox' }, text: 'A Game Pass belongs to an experience, so publish it first: File > Publish to Roblox.' },
      { title: 'Open the Creator Hub', scene: 'hub', hubPage: 'creations', target: 'hub.experience', action: 'click', text: 'On create.roblox.com > Creations, open your experience.' },
      { title: 'Monetization > Passes', scene: 'hub', hubPage: 'experience', target: 'hub.passes', action: 'click', text: 'In the left menu open Monetization, then Passes.' },
      { title: 'Create a Pass', scene: 'hub', hubPage: 'passes', target: 'hub.createpass', action: 'click', text: 'Press "Create a Pass". Upload a square icon (512x512 works well), add a name and description, then Create Pass.' },
      { title: 'Put it on sale', scene: 'hub', hubPage: 'pass', target: 'hub.forsale', action: 'click', text: 'Open the pass, go to Sales, switch "Item for Sale" on and enter a price in Robux.' },
      { title: 'Save', scene: 'hub', hubPage: 'pass', target: 'hub.save', action: 'click', text: 'Save changes and copy the Pass ID.' },
      { title: 'Give the item to buyers', scene: 'studio', target: 'exp.sss', action: 'click', code: GAMEPASS_CODE, text: 'Put your Tool in ServerStorage named "MyItem", add this Script to ServerScriptService, and paste your Pass ID.' },
    ],
  },
  {
    id: 'sell-ugc', title: 'Upload and sell an avatar accessory (UGC)', icon: '🎩', for: 'item',
    summary: 'Wearable items are meshes uploaded through the Creator Hub after Roblox validation.',
    steps: [
      { title: 'Check you are eligible', scene: 'hub', hubPage: 'avatar', target: 'hub.avataritems', action: 'click', text: 'Selling avatar items needs an ID-verified account and fees set by Roblox. The Creator Hub > Avatar Items page shows the current requirements.' },
      { title: 'Import the mesh', scene: 'studio', ribbon: 'HOME', target: 'rib.import3d', action: 'click', text: 'Import your GLB/OBJ with Import 3D (see the mesh guide). Stay under ~4,000 triangles.' },
      { title: 'Fit it', scene: 'studio', ribbon: 'AVATAR', target: 'rib.fitting', action: 'click', text: 'Avatar tab > Accessory Fitting Tool: choose the accessory type (Hat, Face, Back...) and adjust it on the mannequin, then Generate.' },
      { title: 'Validate', scene: 'studio', ribbon: 'AVATAR', target: 'rib.validate', action: 'click', text: 'Run the validation. Fix every reported issue (size, triangles, textures).' },
      { title: 'Upload', scene: 'hub', hubPage: 'avatar', target: 'hub.upload', action: 'click', text: 'Right-click the accessory > Save to Roblox, or upload on Creator Hub > Avatar Items. Add the name, description and tags.' },
      { title: 'Set the price and publish', scene: 'hub', hubPage: 'avatar', target: 'hub.publishitem', action: 'click', text: 'Pay the upload fee, choose a price (above the minimum shown) and publish to the Marketplace.' },
    ],
  },
  {
    id: 'build-map', title: 'Build a map with AI', icon: '🗺️', for: 'map',
    summary: 'From a sentence to a playable level: generate, check, export, and finish it in Studio.',
    steps: [
      { title: 'Describe the level', scene: 'kit', target: 'kit.prompt', action: 'type', typeText: 'hard lava obby with 25 stages', text: 'In Map Builder describe the map, or pick a type (Obby, Arena, Race, City, Maze, Island) and its settings.' },
      { title: 'Generate', scene: 'kit', target: 'kit.generate', action: 'click', text: 'The AI chooses the settings; the builder lays out the level with fixed rules - every jump possible, checkpoints in order, a part budget for phones.' },
      { title: 'Read the quality report', scene: 'kit', target: 'kit.report', action: 'look', text: 'The score must pass. Warnings tell you what to playtest (hard jumps, busy areas).' },
      { title: 'Try other seeds', scene: 'kit', target: 'kit.seed', action: 'click', text: 'Same settings, new seed = a new layout. Keep the one you like.' },
      { title: 'Export and insert', scene: 'studio', target: 'exp.workspace', action: 'rightclick', menu: { at: 'exp.workspace', items: ['Insert Object', 'Insert from File...', 'Paste Into'], pick: 'Insert from File...' }, text: 'Export .rbxmx, then in Studio right-click Workspace > Insert from File. Delete the default Baseplate if the map has its own floor.' },
      { title: 'Lighting', scene: 'studio', target: 'exp.lighting', action: 'click', text: 'The map includes a LightingSetup script that sets the mood on start. You can also tweak Lighting in Properties.' },
      { title: 'Playtest the whole map', scene: 'studio', ribbon: 'TEST', target: 'rib.play', action: 'click', key: 'F5', text: 'Play from start to finish. Checkpoints, kill bricks, laps and collectibles are scripted already.' },
    ],
  },
  {
    id: 'publish-map', title: 'Publish your map as a game and earn', icon: '🚀', for: 'map',
    summary: 'Publish the place, make it public, and earn with passes, products and Premium payouts.',
    steps: [
      { title: 'Publish to Roblox', scene: 'studio', target: 'menu.file', action: 'click', menu: { at: 'menu.file', items: ['New', 'Open from File...', 'Save to File', 'Publish to Roblox', 'Publish to Roblox As...'], pick: 'Publish to Roblox' }, text: 'File > Publish to Roblox (Alt+P).' },
      { title: 'Name the experience', scene: 'studio', dialog: 'publish', target: 'dlg.name', action: 'type', typeText: 'Lava Tower Obby', text: 'Use a short, searchable name. The AI listing below can suggest one.' },
      { title: 'Describe it', scene: 'studio', dialog: 'publish', target: 'dlg.desc', action: 'type', typeText: '25 stages of lava jumps with checkpoints.', text: 'Say what players do in one line, then list features.' },
      { title: 'Create', scene: 'studio', dialog: 'publish', target: 'dlg.create', action: 'click', text: 'Choose the genre and devices, then press Create.' },
      { title: 'Make it public', scene: 'studio', ribbon: 'HOME', dialog: 'gamesettings', target: 'gs.public', action: 'click', text: 'Home > Game Settings > Permissions: set Playability to Public, then Save.' },
      { title: 'Add icon and thumbnails', scene: 'hub', hubPage: 'experience', target: 'hub.configure', action: 'click', text: 'On the Creator Hub, open the experience > Configure > Places/Thumbnails. A clear icon and 3 strong thumbnails matter most.' },
      { title: 'Monetize', scene: 'hub', hubPage: 'experience', target: 'hub.passes', action: 'click', text: 'Add Game Passes (skip stage, VIP, speed coil) and Developer Products (extra lives). Premium players spending time in your game also earn you engagement payouts.' },
    ],
  },
  {
    id: 'sell-map', title: 'Sell the map itself', icon: '🏷️', for: 'map',
    summary: 'Other creators buy ready-made maps on the Creator Store.',
    steps: [
      { title: 'Group the map', scene: 'studio', target: 'exp.model', action: 'click', text: 'The exported map is already one Model with Folders (Stages, Checkpoints...). Keep the scripts inside it so buyers get a working level.' },
      { title: 'Save to Roblox', scene: 'studio', target: 'exp.model', action: 'rightclick', menu: { at: 'exp.model', items: ['Copy', 'Duplicate', 'Save to Roblox...', 'Export Selection...'], pick: 'Save to Roblox...' }, text: 'Right-click the map > Save to Roblox...' },
      { title: 'List it', scene: 'studio', dialog: 'assetconfig', target: 'dlg.store', action: 'click', text: 'Turn on Creator Store distribution, write the listing (the AI can draft it) and set a price if your account is eligible.' },
      { title: 'Submit', scene: 'studio', dialog: 'assetconfig', target: 'dlg.submit', action: 'click', text: 'Submit, wait for moderation, then add screenshots to the listing on the Creator Hub.' },
    ],
  },
];

export function guidesFor(kind: 'item' | 'map' | null): Guide[] {
  if (!kind) return GUIDES;
  return GUIDES.filter((g) => g.for === kind || g.for === 'both');
}
