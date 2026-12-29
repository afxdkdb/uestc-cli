@Entry
@Component
struct CampusExam {
  private heading: string = '下一场考试';
  @LocalStorageProp('examTime') time: string = '未开启';
  @LocalStorageProp('examName') title: string = '打开应用设置卡片';
  @LocalStorageProp('examPlace') detail: string = '偏好 · 手机提醒与隐私';

  build() {
    Column({ space: 5 }) {
      Row({ space: 6 }) {
        Image($r('app.media.campus')).width(20).height(20)
        Text(this.heading).fontSize(13).fontColor('#5146B4').fontWeight(FontWeight.Medium)
      }.width('100%')
      Blank()
      Text(this.time).width('100%').fontSize(19).fontWeight(FontWeight.Bold)
        .fontColor('#342F80').maxLines(1).minFontSize(13).maxFontSize(19)
      Text(this.title).fontSize(15).fontColor('#16213C').fontWeight(FontWeight.Medium)
        .width('100%').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
      Text(this.detail).fontSize(12).fontColor('#526080').width('100%')
        .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
    }.width('100%').height('100%').alignItems(HorizontalAlign.Start).padding(14)
    .linearGradient({ angle: 135, colors: [['#FFF1CE', 0], ['#F5F0FF', 1]] })
    .onClick(() => {
      postCardAction(this, { action: 'router', abilityName: 'EntryAbility', params: { campusTarget: 'revision' } });
    })
  }
}
