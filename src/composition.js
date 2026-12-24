// 每个组分对应实际构成生物结构的分子或分子复合体。
const groups = {
  dna:['DNA','dna','双链反向平行螺旋：脱氧核糖-磷酸骨架在外，内部以 A–T（金/青）与 G–C（紫/绿）碱基配对。'],
  histone:['组蛋白','histone','H2A、H2B、H3、H4 各两分子组成八聚体核心，供 DNA 缠绕形成核小体。'],
  rna:['RNA','rna','单链核糖-磷酸骨架，内部碱基呈侧向排布，包括前体 RNA 与核糖体 RNA 等。'],
  pore:['核孔复合体','ring','八重对称跨双层核膜通道，含胞质环、跨膜支架、核质环及中央通道纤维。'],
  lipid:['膜磷脂','lipid','亲水极性头朝向水相，两条疏水脂肪酸尾相对排列，自组装成封闭双分子层膜。'],
  channel:['水通道蛋白','channel','跨膜 α 螺旋束围成中央狭孔，允许水分子沿渗透梯度单列通过。'],
  pump:['V 型质子泵','pump','跨膜 V₀ 转子环与伸入水相的 V₁ 六聚体催化头通过中央轴相连，水解 ATP 转运 H⁺。'],
  salt:['无机离子','ions','H⁺、K⁺、Ca²⁺、Cl⁻ 等带电微粒溶于水相，维持酸碱、渗透压与信号平衡。'],
  water:['水','water','H₂O 弯曲分子，一个氧原子与两个氢原子以约 104.5° 键角相连，构成生命介质。'],
  fusion:['囊泡融合蛋白','fusion','SNARE 类四螺旋束在相对的膜表面之间拉链式卷曲，促进膜融合。'],
  enzyme:['水解酶','enzyme','折叠球状蛋白表面具有凹陷的活性口袋，可结合并催化分解大分子底物。'],
  cargo:['消化产物','small','由水解产生的氨基酸、单糖与短链脂肪酸等小分子混合物。'],
  tubulin:['微管蛋白','tube','α（青）、β（金）异二聚体首尾相连成原丝，纤毛外周呈 13+10 双联体与中央 2 根微管排布。'],
  dynein:['轴丝动力蛋白','dynein','锚定于 A 微管并向相邻 B 微管伸出马达头，利用 ATP 驱动双联体滑动。'],
  spoke:['轴丝连接蛋白','spoke','径向辐条自外周 A 微管指向中央微管对，配合连接环协调轴丝弯曲。'],
  atp:['ATP','atp','腺嘌呤双环连结五碳核糖，再依次连接 α、β、γ 三个磷酸基团（金）。'],
  actin:['肌动蛋白','actin','球状 G-肌动蛋白紧密聚合成双股右手螺旋 F-肌动蛋白微丝。'],
  myosin:['肌球蛋白','motor','卷曲螺旋尾与杠杆颈连接两个球状马达头，头域含 ATP 结合位点。'],
  arp:['Arp2/3 复合体','arp','七亚基楔形复合体结合于母微丝侧壁，按约 70° 夹角成核分枝子微丝。'],
  sterol:['膜甾醇','sterol','三六元环加一五元环稠合刚性骨架，一端带极性羟基，插入脂双层尾部之间。'],
  transport:['跨膜转运蛋白','channel','多段跨膜 α 螺旋围成受控通道，选择性转运离子或小分子。'],
  glyco:['表面糖蛋白','glyco','跨膜蛋白螺旋外端连接分支状寡糖链，伸向膜外参与保护与识别。'],
  chl:['叶绿素 a / b','pigment','中心含 Mg²⁺（金）的卟啉/氯林共轭大环吸收光能，侧链长植醇尾锚定于膜蛋白。'],
  carotene:['类胡萝卜素','polyene','两端各带一个六元 β-紫罗兰酮环，中间由共轭多烯链连接并带甲基侧支。'],
  galacto:['半乳糖脂','galacto','亲水半乳糖环头基连接甘油与两条脂肪酸尾，是类囊体膜的主要脂质。'],
  photo:['光系统蛋白','photo','跨类囊体膜的多螺旋复合体，内部嵌套叶绿素与类胡萝卜素参与光反应电子传递。'],
  rubisco:['RuBisCO','rubisco','8 个大亚基（青）组成双层桶状核心，上下各覆 4 个小亚基（金）构成固碳酶。'],
  synthase:['ATP 合酶','pump','跨膜 F₀/CF₀ 转子环由质子流驱动，经中央轴转动 F₁ 六聚体合成 ATP。'],
  rod:['旁轴杆蛋白','rod','平行交联的蛋白纤维晶格，紧邻眼虫鞭毛轴丝外侧调节弯曲力学。'],
  tag:['中性脂质','fat','甘油骨架酯化连接三条脂肪酸链（含不饱和弯折），聚集成眼点疏水脂滴。'],
  linker:['EPYC1','flex','柔性无序蛋白主链上分布多个结合模体，将多个 RuBisCO 交联成蛋白核基质。'],
  starch:['淀粉鞘','starch','葡萄糖六元吡喃环通过 α-1,4 糖苷键连成螺旋状多糖板层，包覆蛋白核。'],
  ca:['碳酸酐酶 CAH3','ca','球状催化酶活性中心配位一个 Zn²⁺（紫），加速 HCO₃⁻ 与 CO₂ 互变。'],
  polyP:['多聚磷酸','chain','多个四面体磷酸单元经磷酸酐键串联成链，并配位 Mg²⁺/Ca²⁺ 阳离子储存磷。'],
  amino:['游离氨基酸','small','液泡内储存的小分子氨基酸（如精氨酸、赖氨酸等）示意颗粒集合。'],
  resp:['呼吸链蛋白','photo','镶嵌于线粒体内膜嵴上的多跨膜 α 螺旋电子传递复合体。'],
  cardio:['心磷脂','cardio','两个磷酸头基经中央甘油桥相连，共携带四条疏水脂肪酸链，稳定内膜蛋白。'],
  glucan:['β-葡聚糖','sugar','葡萄糖六元环以 β-1,3 主链和 β-1,6 分支相连，交织构成酵母细胞壁骨架。'],
  mannose:['甘露糖蛋白','mannose','外层核心蛋白连接多条分支状甘露糖六元环寡糖链，形成细胞壁刷层。'],
  chitin:['几丁质','chitin','N-乙酰葡萄糖胺六元环以 β-1,4 键连成刚性直链，带侧链乙酰基。'],
  ergo:['麦角甾醇','sterol','酵母质膜特征甾醇：四稠环平面核心带极性羟基与支链尾，调控膜流动性。'],
  sphingo:['鞘脂','lipid','较长饱和疏水链搭配极性肌醇磷酸头基，与麦角甾醇协同加固酵母质膜。'],
  pma:['Pma1 质子泵','pump','酵母质膜跨膜 H⁺-ATP 酶：跨膜螺旋域与胞内催化头相连，消耗 ATP 泵出 H⁺。']
}

const nucleus='dna histone rna pore lipid water salt'
const vacuole='pump water salt lipid fusion'
const digestion='enzyme cargo pump fusion lipid water salt'
const axoneme='tubulin dynein spoke atp lipid salt'
const plastid='chl carotene galacto photo synthase rubisco dna water'
const common={细胞核:nucleus,伸缩泡:vacuole,食物泡:digestion,叶绿体:plastid,鞭毛:axoneme}
const profiles={
  草履虫:{大核:nucleus,伸缩泡:`${vacuole} channel`,纤毛:axoneme,口沟:'tubulin actin dynein lipid glyco atp'},
  眼虫:{眼点:'carotene tag',鞭毛:`${axoneme} rod`},
  变形虫:{伪足:'actin myosin arp atp lipid salt water',细胞膜:'lipid sterol transport glyco actin'},
  衣藻:{蛋白核:'rubisco linker ca starch galacto water'},
  酵母菌:{液泡:'polyP amino pump enzyme salt lipid water',线粒体:'resp synthase cardio dna rna atp water salt',细胞壁:'glucan mannose chitin water',细胞膜:'ergo lipid sphingo pma transport glyco'}
}
export function composition(species,part){
  const keys=profiles[species][part]??common[part]
  if(!keys)throw Error(`缺少组分：${species} / ${part}`)
  return keys.split(' ').map(key=>{
    const [name,shape,description]=groups[key]
    return {key,name,shape,description}
  })
}