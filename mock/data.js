// POC用ダミーデータ。選挙区・候補者・政党・支持状況はすべて架空。
window.MOCK = (() => {
  const districts = {
    d3: { id: "d3", name: "みなと県 第3区", block: "みなみ関東ブロック" },
    d4: { id: "d4", name: "みなと県 第4区", block: "みなみ関東ブロック" },
  };

  const parties = [
    { id: "p1", name: "未来創生党", kana: "みらいそうせいとう" },
    { id: "p2", name: "市民連合", kana: "しみんれんごう" },
    { id: "p3", name: "くらし共生党", kana: "くらしきょうせいとう" },
    { id: "p4", name: "自由改革の会", kana: "じゆうかいかくのかい" },
    { id: "p5", name: "地域第一党", kana: "ちいきだいいちとう" },
    { id: "p6", name: "みどりネット", kana: "みどりねっと" },
    { id: "p7", name: "新しい日本党", kana: "あたらしいにほんとう" },
  ];

  const candidates = [
    { id: "c1", district: "d3", name: "青木 誠", kana: "あおき まこと", party: "p1" },
    { id: "c2", district: "d3", name: "石田 さくら", kana: "いしだ さくら", party: "p2" },
    { id: "c3", district: "d3", name: "上野 隆", kana: "うえの たかし", party: "p4" },
    { id: "c4", district: "d3", name: "小川 恵美", kana: "おがわ えみ", party: "p3" },
    { id: "c5", district: "d3", name: "川村 大輔", kana: "かわむら だいすけ", party: null },
    { id: "c6", district: "d4", name: "佐々木 修", kana: "ささき おさむ", party: "p1" },
    { id: "c7", district: "d4", name: "田中 由香", kana: "たなか ゆか", party: "p6" },
    { id: "c8", district: "d4", name: "中村 健", kana: "なかむら けん", party: "p5" },
    { id: "c9", district: "d4", name: "藤井 真理", kana: "ふじい まり", party: "p2" },
  ];

  const categories = [
    { id: "local", name: "その地区の政策" },
    { id: "national", name: "国の政策" },
    { id: "social", name: "子育て・社会のテーマ" },
  ];

  const topics = [
    { id: "t1", cat: "local", name: "湾岸道路の延伸", keys: ["道路", "延伸", "湾岸", "交通"] },
    { id: "t2", cat: "local", name: "駅前の再開発", keys: ["駅前", "再開発", "まちづくり"] },
    { id: "t3", cat: "local", name: "液状化・水害対策の強化", keys: ["液状化", "水害", "防災", "災害"] },
    { id: "t4", cat: "national", name: "消費税の減税", keys: ["消費税", "減税", "税金", "税"] },
    { id: "t5", cat: "national", name: "社会保険料の引き下げ", keys: ["社会保険", "保険料", "手取り"] },
    { id: "t6", cat: "national", name: "最低賃金の引き上げ", keys: ["最低賃金", "賃金", "給料", "賃上げ"] },
    { id: "t7", cat: "national", name: "防衛費の増額", keys: ["防衛", "安全保障"] },
    { id: "t8", cat: "national", name: "原発の再稼働", keys: ["原発", "原子力", "エネルギー", "電気"] },
    { id: "t9", cat: "social", name: "児童手当の拡充", keys: ["子育て", "児童手当", "子ども", "保育"] },
    { id: "t10", cat: "social", name: "高校・大学の授業料無償化", keys: ["教育", "学費", "授業料", "無償化", "大学"] },
    { id: "t11", cat: "social", name: "同性婚の法制化", keys: ["同性婚", "LGBT", "同性"] },
    { id: "t12", cat: "social", name: "選択的夫婦別姓", keys: ["夫婦別姓", "別姓", "名字", "苗字"] },
  ];

  // 複数トピックをまとめて指す言葉
  const groups = [
    { keys: ["家計", "物価", "お金", "生活費"], topics: ["t4", "t5", "t6"] },
    { keys: ["地元", "地域", "地区", "この辺"], topics: ["t1", "t2", "t3"] },
    { keys: ["子育て"], topics: ["t9", "t10"] },
  ];

  // 支持状況（ダミー）。id とトピックから決まった値を返す
  const STANCES = ["agree", "oppose", "neutral", "nodata"];
  function hash(s) {
    let h = 2166136261;
    for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 100;
  }
  function stance(targetId, topicId) {
    const n = hash(targetId + ":" + topicId);
    if (n < 38) return "agree";
    if (n < 68) return "oppose";
    if (n < 84) return "neutral";
    return "nodata";
  }

  return { districts, parties, candidates, categories, topics, groups, stance, STANCES };
})();
