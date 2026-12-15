"""Isolated safety checks. No system keychain, live server or personal files."""
import base64
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch, Mock

from highhxapp.clipboard_sync import exchange
from highhxapp.transfers import Transfers, Endpoint
from highhxapp.project_store import ProjectStore
from highhxapp.network_activity import sockets,counters
from highhxapp.system_monitor import mac_activity,mac_gpu,mac_sensors,mac_swap
from highhxapp.disk_inventory import storage_categories


class Boundaries(unittest.TestCase):
    def setUp(self):
        directory=TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root=Path(directory.name).resolve()

    def test_encrypted_exchange_conflicts(self):
        payload=base64.b64encode(bytes(range(60))).decode()
        data=dict(folder=str(self.root),collection='snippets',action='read')
        initial=exchange(data,Path.resolve)
        data.update(action='merge',confirm=True,version=initial['version'],payload=payload)
        exchange(data,Path.resolve)
        with self.assertRaises(ValueError):exchange(data,Path.resolve)
        backup=self.root/'other'
        backup.write_text('untouched')
        (self.root/'highhx-clipboard.enc').symlink_to(backup)
        with self.assertRaises(ValueError):exchange(dict(data,collection='clipboard'),Path.resolve)
        self.assertEqual(backup.read_text(),'untouched')

    def test_keychain_reference(self):
        vault=Mock()
        queue=Transfers()
        self.addCleanup(queue.close)
        with patch('highhxapp.transfers.platform_credentials',return_value=vault):
            profile=queue.action(self.root,Path.resolve,dict(action='save',protocol='webdav',host='example.invalid',
                user='demo',password='fixture-only-value',region='us-east-1'))
            vault.set.assert_called_once_with('transfer-'+profile['id'],'fixture-only-value')
            self.assertNotIn('password',profile)
            for path in self.root.iterdir():
                if path.is_file():self.assertNotIn(b'fixture-only-value',path.read_bytes())
            request=dict(action='forget',profile=profile['id'],confirm=True)
            queue.action(self.root,Path.resolve,request)
            vault.delete.assert_called_once_with('transfer-'+profile['id'])

    def test_remote_change_and_queued_source_replacement(self):
        queue=Transfers()
        self.addCleanup(queue.close)
        def run(action,**args):
            return queue.action(self.root,Path.resolve,dict(action=action,**args))
        profile=run('save',protocol='sftp',host='example.invalid',user='demo',region='us-east-1')
        local=self.root/'sample.txt'
        local.write_text('original')
        options=dict(profile=profile['id'],local=str(local),remote='/sample.txt',confirm=True)
        with patch.object(queue.pool,'submit') as submit,patch.object(Endpoint,'listing',return_value=[]),patch.object(Endpoint,'move') as move:
            run('upload',**options)
            local.rename(self.root/'original')
            local.write_text('replacement')
            submit.call_args.args[0]()
            self.assertIn('source changed',run('state')['history'][0]['error'])
            move.assert_not_called()
            move.side_effect=lambda path,file,upload:file.write_text('changed')
            with self.assertRaisesRegex(ValueError,'changed'):
                run('write',version='stale',text='unapproved',**options)
            self.assertEqual(move.call_count,1)

    def test_task_merge_rolls_back_on_stale_revision(self):
        store=ProjectStore(self.root)
        project=store.action(dict(action='create',name='Desk'))['id']
        def run(action,**args):return store.action(dict(action=action,project=project,**args))
        for title in ('One','Two'):run('save_task',task=dict(title=title))
        rows=run('planner')['tasks']
        run('plan_task',id=rows[1]['id'],revision=rows[1]['revision'],area='Changed')
        rows[0]['title']='Attempted overwrite'
        with self.assertRaisesRegex(ValueError,'changed'):
            run('receive_tasks',updates=rows,confirm=True)
        current=run('planner')['tasks']
        self.assertEqual(current[0]['title'],'One')
        self.assertEqual(current[1]['area'],'Changed')

    def test_metric_parsers(self):
        fixtures={'IOBlockStorageDriver':[{'Statistics':{'Bytes (Read)':12,'Bytes (Write)':8}}],
                  'IOAccelerator':[{'PerformanceStatistics':{'Device Utilization %':58}}],
                  'AppleSmartBattery':[{'CycleCount':55,'DesignCapacity':100,'AppleRawMaxCapacity':85}],
                  'IOHWControl':[{'type':'fan-rpm','current-value':1200,'location':'fan'}]}
        with patch('highhxapp.system_monitor.registry_rows',side_effect=lambda key:fixtures.get(key,[])):
            self.assertEqual(mac_activity(),[12,8])
            self.assertEqual(mac_gpu(),[58])
            self.assertEqual(mac_sensors()['fan'],'1200 RPM')
            self.assertEqual(mac_sensors()['Battery cycles'],'55')
        with patch('highhxapp.system_monitor.system_command',return_value='total = 10.00M free = 1.00M'):
            self.assertEqual(mac_swap()['swap_free'],1048576)
        self.assertEqual(dict(storage_categories({'.jpg':12,'.png':3,'.txt':10})),{'Images':15,'Documents':10})
        self.assertEqual(next(sockets('p12\ncApp\nn[::1]:25->[::2]:30'))['ip'],'::2')
        self.assertEqual(next(counters('App.12,70,92,'))['sent'],92)

    def test_recurrence_preserves_planning_area_and_resets_checklist(self):
        store=ProjectStore(self.root)
        project=store.action(dict(action='create',name='Team'))['id']
        def run(action,**args):
            return store.action(dict(action=action,project=project,**args))
        run('save_task',task=dict(title='Close period',due='2028-01-31',recurrence='monthly',
            area='Finance',bucket='Inbox',checks=[dict(title='Reconcile',done=True)]))
        first=run('planner')['tasks'][0]
        run('save_task',id=first['id'],task=dict(first,status='done'))
        old,new=run('planner')['tasks']
        self.assertEqual(new['area'],'Finance')
        self.assertEqual(new['due'],'2028-02-29')
        self.assertNotEqual(old['uid'],new['uid'])
        self.assertTrue(old['checks'][0]['done'])
        self.assertFalse(new['checks'][0]['done'])
