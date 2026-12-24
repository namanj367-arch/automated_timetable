# Generated manually for school-wise 1-to-1 TimetableConfiguration

from django.db import migrations, models
import django.db.models.deletion


def assign_existing_configs_to_schools(apps, schema_editor):
    TimetableConfiguration = apps.get_model("master", "TimetableConfiguration")
    School = apps.get_model("master", "School")
    Programme = apps.get_model("master", "Programme")

    used_school_ids = set(
        TimetableConfiguration.objects.filter(school__isnull=False).values_list("school_id", flat=True)
    )

    for cfg in TimetableConfiguration.objects.filter(school__isnull=True).order_by("id"):
        # Try matching a programme with the same/similar name to find its school
        prog = (
            Programme.objects.filter(school__isnull=False)
            .filter(models.Q(name__iexact=cfg.name) | models.Q(short_form__iexact=cfg.name))
            .exclude(school_id__in=used_school_ids)
            .first()
        )
        school = prog.school if prog else School.objects.exclude(id__in=used_school_ids).order_by("id").first()
        if school is not None:
            cfg.school = school
            cfg.save(update_fields=["school"])
            used_school_ids.add(school.id)
        else:
            cfg.delete()


class Migration(migrations.Migration):

    dependencies = [
        ("master", "0006_sectionroomassignment_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="timetableconfiguration",
            name="school",
            field=models.OneToOneField(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="configuration",
                to="master.school",
            ),
        ),
        migrations.RunPython(assign_existing_configs_to_schools, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="timetableconfiguration",
            name="school",
            field=models.OneToOneField(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="configuration",
                to="master.school",
            ),
        ),
    ]

